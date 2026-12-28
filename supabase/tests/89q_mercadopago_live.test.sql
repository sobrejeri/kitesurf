\set ON_ERROR_STOP on
-- Mercado Pago, recebimento real: claim e liquidação do modo live. Tudo dentro de uma transação com ROLLBACK.
begin;
do $$
declare
  b public.bookings; other uuid; q jsonb; ref uuid; amt integer; v_id uuid; v_ref uuid; n integer;
  qpos_before bigint; qpos_after bigint; r text;
  function_ok boolean;
begin
  -- Privilégios: só o servidor (service_role) executa; nenhum papel do cliente.
  assert not has_function_privilege('authenticated','public.vento_claim_mercadopago_live_checkout(uuid,uuid,integer)','EXECUTE');
  assert not has_function_privilege('anon','public.vento_claim_mercadopago_live_checkout(uuid,uuid,integer)','EXECUTE');
  assert not has_function_privilege('authenticated','public.vento_settle_mercadopago_live_checkout(uuid,text,text,integer,text,integer,timestamptz)','EXECUTE');
  assert not has_function_privilege('anon','public.vento_settle_mercadopago_live_checkout(uuid,text,text,integer,text,integer,timestamptz)','EXECUTE');
  if exists (select 1 from pg_roles where rolname='service_role') then
    assert has_function_privilege('service_role','public.vento_claim_mercadopago_live_checkout(uuid,uuid,integer)','EXECUTE');
    assert has_function_privilege('service_role','public.vento_settle_mercadopago_live_checkout(uuid,text,text,integer,text,integer,timestamptz)','EXECUTE');
  end if;
  -- O modo live existe na tabela, e só sandbox e live.
  assert exists (select 1 from pg_constraint where conrelid='public.vento_mercadopago_checkouts'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%sandbox%' and pg_get_constraintdef(oid) like '%live%'), 'mode check allows sandbox and live';

  select * into strict b from public.bookings where instructor_id is not null and not is_test order by code limit 1;
  select id into strict other from public.profiles where role='student' and id<>b.student_id order by id limit 1;

  -- Reserva REAL aguardando pagamento, criada agora.
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-LIVE-V1',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment')
    returning id,total_cents into v_id,amt;

  -- Configuração inválida e dono errado.
  begin perform public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,0); raise exception 'max 0 accepted';
    exception when invalid_parameter_value then null; end;
  begin perform public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,13); raise exception 'max 13 accepted';
    exception when invalid_parameter_value then null; end;
  assert public.vento_claim_mercadopago_live_checkout(v_id,other,1) is null, 'another student cannot claim';
  assert public.vento_claim_mercadopago_live_checkout(gen_random_uuid(),b.student_id,1) is null, 'unknown booking';

  -- Janela: o link só abre enquanto restam pelo menos 2 dos 9 minutos (reserva com até 7 minutos de idade).
  declare w_id uuid; begin
    insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,created_at,
      total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
      values('MP-LIVE-W1',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,clock_timestamp()-interval '7 minutes 30 seconds',
        1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into w_id;
    assert public.vento_claim_mercadopago_live_checkout(w_id,b.student_id,1) is null, 'too late to open the link (under 2 minutes of use left)';
    assert not exists (select 1 from public.vento_mercadopago_checkouts where booking_id=w_id), 'no checkout row for a late claim';
    insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,created_at,
      total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
      values('MP-LIVE-W2',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,clock_timestamp()-interval '6 minutes',
        1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into w_id;
    assert public.vento_claim_mercadopago_live_checkout(w_id,b.student_id,1)->>'claimed'='true', 'still inside the window';
    assert (select c.expires_at - bk.created_at from public.vento_mercadopago_checkouts c join public.bookings bk on bk.id=c.booking_id where c.booking_id=w_id) = interval '9 minutes', 'the link expires 9 minutes after the booking';
  end;

  -- Reserva de TESTE nunca entra no caminho real.
  declare t_id uuid; begin
    insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
      total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
      values('MP-LIVE-T1',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
        1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',true,'awaiting_payment') returning id into t_id;
    assert public.vento_claim_mercadopago_live_checkout(t_id,b.student_id,1) is null, 'a test booking is never charged';
  end;

  -- Claim: valor do banco, janela de 9 minutos, uma tentativa por reserva.
  q := public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1);
  ref := (q->>'reference')::uuid;
  assert q->>'claimed'='true' and (q->>'amount')::int=amt and ref is not null and (q->>'max_installments')::int=1, 'claimed with the frozen amount';
  assert (select mode='live' and amount_cents=amt and expires_at = (select created_at from public.bookings where id=v_id) + interval '9 minutes'
    from public.vento_mercadopago_checkouts where reference=ref), 'live row, 9-minute window';
  assert public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'claimed'='false', 'a second claim never creates another link';

  -- Antes do link existir (status creating) nada liquida.
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'pix',1,clock_timestamp())='conflict', 'not pending yet';
  assert public.vento_settle_mercadopago_live_checkout(gen_random_uuid(),'live-pref-0001','111222',amt,'pix',1,clock_timestamp())='unknown';
  update public.vento_mercadopago_checkouts set status='pending',link_id='live-pref-0001',checkout_url='https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=live-pref-0001' where reference=ref;
  assert public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'url' is not null, 'the pending link is returned again';

  -- Recibos que não batem: conflito e nada muda.
  assert public.vento_settle_mercadopago_live_checkout(ref,'other-pref-0009','111222',amt,'pix',1,clock_timestamp())='conflict', 'wrong preference';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt+1,'pix',1,clock_timestamp())='conflict', 'wrong amount';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt-1,'pix',1,clock_timestamp())='conflict', 'wrong amount (less)';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'pix',2,clock_timestamp())='conflict', 'pix is never installments';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'credit_card',2,clock_timestamp())='conflict', 'above the configured installments';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'boleto',1,clock_timestamp())='conflict', 'only pix and credit card';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','0123',amt,'pix',1,clock_timestamp())='conflict', 'malformed charge id';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'pix',1,clock_timestamp()+interval '10 minutes')='conflict', 'paid in the future';
  assert (select status from public.vento_mercadopago_checkouts where reference=ref)='pending' and (select status from public.bookings where id=v_id)='awaiting_payment', 'nothing changed by refused receipts';
  assert not exists (select 1 from public.audit_logs where action='booking.payment_confirmed' and entity_id=v_id::text), 'no audit for refused receipts';

  -- Liquidação válida: o checkout fica pago e a RESERVA É CONFIRMADA, instrutor vai ao fim da fila, com auditoria.
  select queue_position into qpos_before from public.instructors where id=b.instructor_id;
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'pix',1,clock_timestamp())='paid';
  assert (select status='confirmed' and confirmed_at is not null from public.bookings where id=v_id), 'booking confirmed by the receipt';
  assert (select status='paid' and method='pix' and installments=1 and charge_id='111222' and order_id='live-pref-0001' from public.vento_mercadopago_checkouts where reference=ref);
  select queue_position into qpos_after from public.instructors where id=b.instructor_id;
  assert qpos_after > qpos_before, 'the instructor turn is used (end of the queue)';
  assert (select count(*) from public.audit_logs where action='booking.payment_confirmed' and entity_id=v_id::text)=1, 'one audit row';
  assert (select reason like 'Mercado Pago payment 111222' and actor_id is null from public.audit_logs where action='booking.payment_confirmed' and entity_id=v_id::text), 'audit names the gateway payment';

  -- Idempotência: repetir o mesmo recibo não confirma de novo; outro recibo para a mesma tentativa é conflito.
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'pix',1,clock_timestamp())='paid';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','999888',amt,'pix',1,clock_timestamp())='conflict', 'a second charge on the same attempt';
  assert public.vento_settle_mercadopago_live_checkout(ref,'live-pref-0001','111222',amt,'credit_card',1,clock_timestamp())='conflict', 'same charge, other method';
  assert (select queue_position from public.instructors where id=b.instructor_id)=qpos_after, 'the queue moved only once';
  assert (select count(*) from public.audit_logs where action='booking.payment_confirmed' and entity_id=v_id::text)=1, 'still one audit row';

  -- Cartão parcelado dentro do limite configurado (3 de até 6).
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-LIVE-V2',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into v_id;
  v_ref := (public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,6)->>'reference')::uuid;
  update public.vento_mercadopago_checkouts set status='pending',link_id='live-pref-0002' where reference=v_ref;
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0002','333444',amt,'credit_card',7,clock_timestamp())='conflict', '7 of 6';
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0002','333444',amt,'credit_card',3,clock_timestamp())='paid';
  assert (select installments=3 and method='credit_card' from public.vento_mercadopago_checkouts where reference=v_ref);
  assert (select status from public.bookings where id=v_id)='confirmed';

  -- Dinheiro recebido nunca gera erro: cada impedimento vira 'review' com o motivo, a reserva não é confirmada.
  -- (a) pago depois da janela do link.
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-LIVE-V3',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into v_id;
  v_ref := (public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'reference')::uuid;
  update public.vento_mercadopago_checkouts set status='pending',link_id='live-pref-0003',expires_at=clock_timestamp()-interval '2 minutes' where reference=v_ref;
  select queue_position into qpos_before from public.instructors where id=b.instructor_id;
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0003','555666',amt,'pix',1,clock_timestamp())='review';
  assert (select status='review' and review_reason='paid_after_window' and charge_id='555666' from public.vento_mercadopago_checkouts where reference=v_ref), 'late payment recorded for manual handling';
  assert (select status from public.bookings where id=v_id)='awaiting_payment', 'a late payment does not confirm';
  assert (select queue_position from public.instructors where id=b.instructor_id)=qpos_before, 'no queue move on review';
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0003','555666',amt,'pix',1,clock_timestamp())='review', 'review is idempotent';

  -- (b) reserva cancelada enquanto o pagamento acontecia.
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-LIVE-V4',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into v_id;
  v_ref := (public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'reference')::uuid;
  update public.vento_mercadopago_checkouts set status='pending',link_id='live-pref-0004' where reference=v_ref;
  update public.bookings set status='cancelled' where id=v_id;
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0004','777000',amt,'pix',1,clock_timestamp())='review';
  assert (select status='review' and review_reason='booking_not_awaiting_payment' from public.vento_mercadopago_checkouts where reference=v_ref);
  assert (select status from public.bookings where id=v_id)='cancelled', 'a cancelled booking stays cancelled';
  assert public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'url' is null, 'no link is offered for a cancelled booking';

  -- (c) regra da primeira compra paga com comissão de afiliado.
  -- O split é calculado por gatilho na inserção: a comissão só existe quando a reserva tem afiliado (partner_id).
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,partner_id,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-LIVE-V5',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,(select id from public.partners order by id limit 1),
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',false,'awaiting_payment') returning id into v_id;
  assert (select partner_cents>0 from public.bookings where id=v_id), 'the fixture has an affiliate commission';
  v_ref := (public.vento_claim_mercadopago_live_checkout(v_id,b.student_id,1)->>'reference')::uuid;
  update public.vento_mercadopago_checkouts set status='pending',link_id='live-pref-0005' where reference=v_ref;
  assert public.vento_settle_mercadopago_live_checkout(v_ref,'live-pref-0005','888111',(select total_cents from public.bookings where id=v_id),'pix',1,clock_timestamp())='review';
  assert (select review_reason from public.vento_mercadopago_checkouts where reference=v_ref)='first_paid_referral_rule';
  assert (select status from public.bookings where id=v_id)='awaiting_payment';

  -- Sandbox e live não se misturam.
  assert public.vento_settle_mercadopago_checkout(v_ref,'live','live-pref-0005','888111',amt,'pix',1,clock_timestamp())='conflict', 'the sandbox settle refuses live references';
  assert public.vento_settle_mercadopago_checkout(v_ref,'sandbox','live-pref-0005','888111',amt,'pix',1,clock_timestamp())='unknown', 'a live reference is unknown to sandbox';
  assert public.vento_settle_mercadopago_live_checkout((select reference from public.vento_mercadopago_checkouts where mode='sandbox' limit 1),'x','1',1,'pix',1,clock_timestamp()) is distinct from 'paid', 'a sandbox reference never settles live';
end $$;
rollback;
select 'PASS: Mercado Pago live receipts (claim, settle, idempotency, review paths, sandbox isolation)';
