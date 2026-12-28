-- Mercado Pago: recebimento real (Pix e cartão de crédito), pronto e DESLIGADO.
--
-- O sandbox continua como está (20261205104419): reservas de teste, recibo que não confirma a aula.
-- Aqui entra o modo 'live', em funções SEPARADAS, para que nenhum caminho de teste toque dinheiro real e
-- nenhum caminho real aceite uma reserva de teste:
--  * claim live: só reserva real (is_test = false), do próprio aluno, aguardando pagamento, com instrutor,
--    e janela do link de 9 minutos (a retenção da vaga é de 10). Uma tentativa por reserva.
--  * settle live: só o servidor (service_role). Confere pedido, cobrança, valor, forma e parcelas; é
--    idempotente; e, se tudo bate, CONFIRMA a reserva na mesma transação, na ordem de locks canônica do
--    fluxo de pagamento (instrutor -> perfil -> reserva), e move o instrutor ao fim da fila.
--  * Dinheiro recebido nunca gera erro: qualquer motivo que impeça confirmar (pago fora da janela, reserva
--    cancelada, instrutor trocado, regra da primeira compra com afiliado) grava o recibo e deixa o
--    checkout em 'review', com o motivo, para tratamento manual (estorno ou confirmação).
--  * O valor vem sempre da reserva (valor congelado, em centavos); o cliente nunca envia valor.
-- Nada aqui liga o checkout: a aplicação só usa o modo live com credenciais e a chave explícita no servidor.
begin;

alter table public.vento_mercadopago_checkouts drop constraint vento_mercadopago_checkouts_mode_check;
alter table public.vento_mercadopago_checkouts
  add constraint vento_mercadopago_checkouts_mode_check check (mode in ('sandbox', 'live'));

-- Trava na função de sandbox: ela só liquida checkouts de sandbox (antes aceitava qualquer p_mode).
create or replace function public.vento_settle_mercadopago_checkout(p_reference uuid,p_mode text,p_order text,p_charge text,
  p_amount integer,p_method text,p_installments integer,p_paid_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare s public.vento_mercadopago_checkouts; b public.bookings; v_booking uuid;
begin
  if p_mode is distinct from 'sandbox' then return 'conflict'; end if;
  select booking_id into v_booking from public.vento_mercadopago_checkouts where reference=p_reference and mode=p_mode;
  if not found then return 'unknown'; end if;
  select * into b from public.bookings where id=v_booking for update;
  select * into s from public.vento_mercadopago_checkouts where reference=p_reference and mode=p_mode for update;
  if s.order_id is not null then
    if s.order_id=p_order and s.charge_id=p_charge and s.method=p_method and s.amount_cents=p_amount and s.installments=p_installments then return s.status; end if;
    return 'conflict';
  end if;
  if s.status<>'pending' or p_order is null or p_order is distinct from s.link_id or p_order !~ '^[A-Za-z0-9_-]{8,100}$'
    or p_charge is null or p_charge !~ '^[1-9][0-9]{0,18}$'
    or p_amount is distinct from s.amount_cents or p_method is null or p_method not in ('pix','credit_card')
    or p_installments is null or p_installments not between 1 and s.max_installments
    or (p_method='pix' and p_installments<>1)
    or p_paid_at is null or p_paid_at<s.created_at-interval '15 seconds'
    or p_paid_at>clock_timestamp()+interval '1 minute' then return 'conflict'; end if;
  if not b.is_test or b.status <> 'awaiting_payment' or p_paid_at > s.expires_at then
    update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,method=p_method,installments=p_installments,paid_at=p_paid_at,status='review',review_reason='expired_or_non_test' where reference=p_reference;
    return 'review';
  end if;
  update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,
    method=p_method,installments=p_installments,paid_at=p_paid_at,status='paid' where reference=p_reference;
  return 'paid';
end $$;

create function public.vento_claim_mercadopago_live_checkout(p_booking uuid, p_student uuid, p_max integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; s public.vento_mercadopago_checkouts;
begin
  if p_max is null or p_max not between 1 and 12 then
    raise exception 'Invalid checkout configuration' using errcode='22023';
  end if;
  select * into b from public.bookings where id=p_booking and student_id=p_student for update;
  if not found or b.is_test then return null; end if;
  select * into s from public.vento_mercadopago_checkouts where booking_id=b.id and mode='live';
  if found then
    return jsonb_build_object('claimed',false,'status',s.status,'link_id',s.link_id,'url',
      case when s.status='pending' and b.status='awaiting_payment' and b.instructor_id is not null
                and s.expires_at>clock_timestamp() then s.checkout_url end);
  end if;
  -- O link vence 9 minutos após a reserva (a retenção da vaga é de 10); exige pelo menos 2 minutos de uso.
  if b.status<>'awaiting_payment' or b.instructor_id is null or b.created_at+interval '9 minutes'<=clock_timestamp()+interval '2 minutes' then
    return null;
  end if;
  insert into public.vento_mercadopago_checkouts(booking_id,mode,amount_cents,max_installments,expires_at)
    values(b.id,'live',b.total_cents,p_max,b.created_at+interval '9 minutes')
    on conflict (booking_id,mode) do nothing returning * into s;
  if not found then return jsonb_build_object('claimed',false,'status','creating'); end if;
  return jsonb_build_object('claimed',true,'reference',s.reference,'amount',s.amount_cents,
    'expires_at',s.expires_at,'max_installments',s.max_installments,'booking_id',b.id);
end $$;

create function public.vento_settle_mercadopago_live_checkout(p_reference uuid, p_order text, p_charge text,
  p_amount integer, p_method text, p_installments integer, p_paid_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare s public.vento_mercadopago_checkouts; b public.bookings; v_booking uuid; v_instructor uuid; v_student uuid; v_reason text;
begin
  select booking_id into v_booking from public.vento_mercadopago_checkouts where reference=p_reference and mode='live';
  if not found then return 'unknown'; end if;
  -- Ordem canônica do pagamento: INSTRUTOR -> PERFIL -> RESERVA (igual a confirm_test_payment), depois o checkout.
  select instructor_id, student_id into v_instructor, v_student from public.bookings where id=v_booking;
  if v_instructor is not null then perform 1 from public.instructors where id=v_instructor for update; end if;
  perform 1 from public.profiles where id=v_student for update;
  select * into b from public.bookings where id=v_booking for update;
  select * into s from public.vento_mercadopago_checkouts where reference=p_reference and mode='live' for update;
  if s.order_id is not null then
    if s.order_id=p_order and s.charge_id=p_charge and s.method=p_method and s.amount_cents=p_amount and s.installments=p_installments then return s.status; end if;
    return 'conflict';
  end if;
  if s.status<>'pending' or p_order is null or p_order is distinct from s.link_id or p_order !~ '^[A-Za-z0-9_-]{8,100}$'
    or p_charge is null or p_charge !~ '^[1-9][0-9]{0,18}$'
    or p_amount is distinct from s.amount_cents or p_method is null or p_method not in ('pix','credit_card')
    or p_installments is null or p_installments not between 1 and s.max_installments
    or (p_method='pix' and p_installments<>1)
    or p_paid_at is null or p_paid_at<s.created_at-interval '15 seconds'
    or p_paid_at>clock_timestamp()+interval '1 minute' then return 'conflict'; end if;

  -- A partir daqui o dinheiro foi recebido: nada levanta erro. O que impedir a confirmação vira 'review'.
  v_reason := case
    when b.is_test then 'test_booking'
    when b.status<>'awaiting_payment' then 'booking_not_awaiting_payment'
    when b.instructor_id is distinct from v_instructor then 'instructor_changed'
    when p_paid_at > s.expires_at then 'paid_after_window'
    when b.partner_cents>0 and exists (select 1 from public.bookings paid where paid.student_id=b.student_id and paid.id<>b.id
      and paid.status in ('confirmed','completed')) then 'first_paid_referral_rule'
    else null end;
  if v_reason is not null then
    update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,method=p_method,installments=p_installments,
      paid_at=p_paid_at,status='review',review_reason=v_reason where reference=p_reference;
    return 'review';
  end if;

  update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,method=p_method,installments=p_installments,
    paid_at=p_paid_at,status='paid' where reference=p_reference;
  update public.bookings set status='confirmed', confirmed_at=now() where id=b.id;
  update public.instructors set queue_position=nextval('public.instructor_queue_seq') where id=b.instructor_id;
  perform public.write_audit('booking.payment_confirmed','booking',b.id::text,jsonb_build_object('status',b.status),
    jsonb_build_object('status','confirmed','method',p_method,'installments',p_installments),'Mercado Pago payment '||p_charge);
  return 'paid';
end $$;

revoke all on function public.vento_claim_mercadopago_live_checkout(uuid,uuid,integer),
  public.vento_settle_mercadopago_live_checkout(uuid,text,text,integer,text,integer,timestamptz) from public,anon,authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.vento_claim_mercadopago_live_checkout(uuid,uuid,integer),
      public.vento_settle_mercadopago_live_checkout(uuid,text,text,integer,text,integer,timestamptz) to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
