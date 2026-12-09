-- Mercado Pago V1: sandbox only. A receipt does not update bookings.
create table public.vento_mercadopago_checkouts (
  reference uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  mode text not null check (mode = 'sandbox'),
  status text not null default 'creating' check (status in ('creating','pending','paid','review')),
  amount_cents integer not null check (amount_cents > 0),
  max_installments smallint not null check (max_installments = 1),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  link_id text unique,
  checkout_url text,
  order_id text unique,
  charge_id text unique,
  method text check (method in ('pix','credit_card')),
  installments smallint check (installments = 1),
  paid_at timestamptz,
  review_reason text,
  unique (booking_id,mode)
);
alter table public.vento_mercadopago_checkouts enable row level security;
revoke all on public.vento_mercadopago_checkouts from public, anon, authenticated;

create function public.vento_claim_mercadopago_checkout(p_booking uuid,p_student uuid,p_mode text,p_max integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; s public.vento_mercadopago_checkouts; fresh boolean;
  valid_until timestamptz; booked_minutes bigint; first_start timestamptz; clean_schedule boolean;
begin
  if p_mode is null or p_mode <> 'sandbox' or p_max is null or p_max <> 1 then
    raise exception 'Invalid checkout configuration' using errcode='22023';
  end if;
  select * into b from public.bookings where id=p_booking and student_id=p_student for update;
  if not found then return null; end if;
  if not b.is_test then return null; end if;
  -- Only a complete, future lesson can expose a checkout, including an existing link.
  select sum(m.minutes),min(m.starts_at),bool_and(m.status='scheduled' and m.starts_at>clock_timestamp())
    into booked_minutes,first_start,clean_schedule
    from public.booking_meetings m where m.booking_id=b.id and m.status<>'cancelled';
  if b.status='awaiting_payment' and b.instructor_id is not null and clean_schedule is true
      and booked_minutes = b.total_hours * 60 then
    valid_until := least(b.created_at+interval '8 minutes',first_start);
  end if;
  select * into s from public.vento_mercadopago_checkouts where booking_id=b.id and mode=p_mode;
  if found then
    return jsonb_build_object('claimed',false,'status',s.status,'link_id',s.link_id,'url',
      case when s.status='pending' and valid_until>=s.expires_at
                    and s.expires_at>clock_timestamp() then s.checkout_url end);
  end if;
  -- Noncommercial fixtures only; production needs a Pix-compatible reservation window.
  if valid_until is null or valid_until<=clock_timestamp()+interval '1 minute' then
    return null;
  end if;
  insert into public.vento_mercadopago_checkouts(booking_id,mode,amount_cents,max_installments,expires_at)
    values(b.id,p_mode,b.total_cents,p_max,valid_until)
    on conflict (booking_id,mode) do nothing returning * into s;
  fresh:=found;
  if not fresh then return jsonb_build_object('claimed',false,'status','creating'); end if;
  return jsonb_build_object('claimed',true,'reference',s.reference,'amount',s.amount_cents,
    'expires_at',s.expires_at,'max_installments',s.max_installments);
end $$;

create function public.vento_settle_mercadopago_checkout(p_reference uuid,p_mode text,p_order text,p_charge text,
  p_amount integer,p_method text,p_installments integer,p_paid_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare s public.vento_mercadopago_checkouts; b public.bookings; v_booking uuid;
begin
  select booking_id into v_booking from public.vento_mercadopago_checkouts where reference=p_reference and mode=p_mode;
  if not found then return 'unknown'; end if;
  select * into b from public.bookings where id=v_booking for update;
  select * into s from public.vento_mercadopago_checkouts where reference=p_reference and mode=p_mode for update;
  if s.order_id is not null then
    if s.order_id=p_order and s.charge_id=p_charge then return s.status; end if;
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
    update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,method=p_method,installments=1,paid_at=p_paid_at,status='review',review_reason='expired_or_non_test' where reference=p_reference;
    return 'review';
  end if;
  update public.vento_mercadopago_checkouts set order_id=p_order,charge_id=p_charge,
    method=p_method,installments=p_installments,paid_at=p_paid_at,status='paid' where reference=p_reference;
  return 'paid';
end $$;

revoke all on function public.vento_claim_mercadopago_checkout(uuid,uuid,text,integer),
  public.vento_settle_mercadopago_checkout(uuid,text,text,text,integer,text,integer,timestamptz) from public,anon,authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    revoke all on public.vento_mercadopago_checkouts from service_role;
    grant select,update(status,link_id,checkout_url,review_reason) on public.vento_mercadopago_checkouts to service_role;
    grant execute on function public.vento_claim_mercadopago_checkout(uuid,uuid,text,integer),
      public.vento_settle_mercadopago_checkout(uuid,text,text,text,integer,text,integer,timestamptz) to service_role;
  end if;
end $$;
