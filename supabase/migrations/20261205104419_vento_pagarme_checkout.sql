-- VentoKite V1: Pagar.me receipts and checkout attempts, disabled by default.
create table public.vento_checkout_gate (
  singleton boolean primary key default true check (singleton),
  live_enabled boolean not null default false
);
insert into public.vento_checkout_gate default values;
alter table public.vento_checkout_gate enable row level security;
revoke all on public.vento_checkout_gate from public, anon, authenticated;

create table public.vento_pagarme_checkouts (
  reference uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  mode text not null check (mode in ('sandbox','live')),
  status text not null default 'creating' check (status in ('creating','pending','paid','review')),
  amount_cents integer not null check (amount_cents > 0),
  max_installments smallint not null check (max_installments between 1 and 12),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  link_id text unique,
  checkout_url text,
  order_id text unique,
  charge_id text unique,
  method text check (method in ('pix','credit_card')),
  installments smallint check (installments between 1 and 12),
  paid_at timestamptz,
  review_reason text,
  unique (booking_id,mode)
);
alter table public.vento_pagarme_checkouts enable row level security;
revoke all on public.vento_pagarme_checkouts from public, anon, authenticated;

create function public.vento_claim_pagarme_checkout(p_booking uuid,p_student uuid,p_mode text,p_max integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; s public.vento_pagarme_checkouts; fresh boolean;
begin
  if p_mode is null or p_mode not in ('sandbox','live') or p_max is null or p_max not between 1 and 12 then
    raise exception 'Invalid checkout configuration' using errcode='22023';
  end if;
  select * into b from public.bookings where id=p_booking and student_id=p_student for update;
  if not found then return null; end if;
  if p_mode='live' and (b.is_test or not (select live_enabled from public.vento_checkout_gate)) then return null; end if;
  select * into s from public.vento_pagarme_checkouts where booking_id=b.id and mode=p_mode;
  if found then
    return jsonb_build_object('claimed',false,'status',s.status,'url',
      case when s.status='pending' and b.status='awaiting_payment' and b.instructor_id is not null
                    and s.expires_at>clock_timestamp() then s.checkout_url end);
  end if;
  -- Reserve two minutes after the link closes for PIX expiry and asynchronous settlement.
  if b.status<>'awaiting_payment' or b.instructor_id is null or b.created_at+interval '8 minutes'<=clock_timestamp()+interval '1 minute' then
    return null;
  end if;
  insert into public.vento_pagarme_checkouts(booking_id,mode,amount_cents,max_installments,expires_at)
    values(b.id,p_mode,b.total_cents,p_max,b.created_at+interval '8 minutes')
    on conflict (booking_id,mode) do nothing returning * into s;
  fresh:=found;
  if not fresh then return jsonb_build_object('claimed',false,'status','creating'); end if;
  return jsonb_build_object('claimed',true,'reference',s.reference,'amount',s.amount_cents,
    'expires_at',s.expires_at,'max_installments',s.max_installments);
end $$;

-- Prevent existing validation/simulation RPCs from confirming a normal reservation
-- for free when the database is explicitly switched to live checkout.
create function public.vento_require_pagarme_receipt()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status='awaiting_payment' and new.status='confirmed' and not old.is_test
    and (select live_enabled from public.vento_checkout_gate)
    and (new.is_test or not exists (
      select 1 from public.vento_pagarme_checkouts
      where booking_id=old.id and mode='live' and status='paid' and amount_cents=old.total_cents
    )) then
    raise exception 'Verified payment required' using errcode='55000';
  end if;
  return new;
end $$;
create trigger vento_require_pagarme_receipt before update of status on public.bookings
  for each row execute function public.vento_require_pagarme_receipt();

create function public.vento_settle_pagarme_checkout(p_reference uuid,p_mode text,p_order text,p_charge text,
  p_amount integer,p_method text,p_installments integer,p_paid_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare s public.vento_pagarme_checkouts; b public.bookings; v_booking uuid; v_student uuid; v_instructor uuid;
begin
  select booking_id into v_booking from public.vento_pagarme_checkouts where reference=p_reference and mode=p_mode;
  if not found then return 'unknown'; end if;
  select student_id,instructor_id into v_student,v_instructor from public.bookings where id=v_booking;
  -- Same order as booking confirmations: instructor -> student profile -> booking.
  if v_instructor is not null then perform 1 from public.instructors where id=v_instructor for update; end if;
  perform 1 from public.profiles where id=v_student for update;
  select * into b from public.bookings where id=v_booking for update;
  select * into s from public.vento_pagarme_checkouts where reference=p_reference and mode=p_mode for update;
  if s.order_id is not null then
    if s.order_id=p_order and s.charge_id=p_charge then return s.status; end if;
    return 'conflict';
  end if;
  if s.status<>'pending' or p_order is null or p_order !~ '^or_[A-Za-z0-9]{4,80}$'
    or p_charge is null or p_charge !~ '^ch_[A-Za-z0-9]{4,80}$'
    or p_amount is distinct from s.amount_cents or p_method is null or p_method not in ('pix','credit_card')
    or p_installments is null or p_installments not between 1 and s.max_installments
    or (p_method='pix' and p_installments<>1)
    or p_paid_at is null or p_paid_at<s.created_at-interval '15 seconds'
    or p_paid_at>clock_timestamp()+interval '1 minute' then return 'conflict'; end if;
  update public.vento_pagarme_checkouts set order_id=p_order,charge_id=p_charge,
    method=p_method,installments=p_installments,paid_at=p_paid_at,status='paid' where reference=p_reference;
  if p_mode='sandbox' then return 'paid'; end if; -- Sandbox never changes a reservation or creates a payout.
  if not (select live_enabled from public.vento_checkout_gate)
    or b.is_test or b.status<>'awaiting_payment' or v_instructor is null
    or b.instructor_id is distinct from v_instructor or b.total_cents<>p_amount
    or b.created_at+interval '10 minutes'<=clock_timestamp()
    or (select coalesce(sum(m.minutes),0) from public.booking_meetings m
      where m.booking_id=b.id and m.status='scheduled' and m.starts_at>clock_timestamp())<>b.total_hours*60
    or exists (select 1 from public.booking_meetings m where m.booking_id=b.id and m.status<>'scheduled')
    or (b.partner_cents>0 and exists (
      select 1 from public.bookings paid where paid.student_id=b.student_id and paid.id<>b.id
        and not paid.is_test and paid.status in ('confirmed','completed')
    )) then
    update public.vento_pagarme_checkouts set status='review',review_reason='booking_not_confirmable' where reference=p_reference;
    return 'review';
  end if;
  begin
    update public.bookings set status='confirmed',confirmed_at=clock_timestamp() where id=b.id;
    update public.instructors set queue_position=nextval('public.instructor_queue_seq') where id=v_instructor;
  exception when sqlstate '55000' or exclusion_violation then
    update public.vento_pagarme_checkouts set status='review',review_reason='booking_conflict' where reference=p_reference;
    return 'review';
  end;
  return 'paid';
end $$;

revoke all on function public.vento_claim_pagarme_checkout(uuid,uuid,text,integer),
  public.vento_settle_pagarme_checkout(uuid,text,text,text,integer,text,integer,timestamptz),
  public.vento_require_pagarme_receipt() from public,anon,authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    revoke all on public.vento_checkout_gate from service_role;
    revoke all on public.vento_pagarme_checkouts from service_role;
    grant select,update(status,link_id,checkout_url,review_reason) on public.vento_pagarme_checkouts to service_role;
    grant execute on function public.vento_claim_pagarme_checkout(uuid,uuid,text,integer),
      public.vento_settle_pagarme_checkout(uuid,text,text,text,integer,text,integer,timestamptz) to service_role;
  end if;
end $$;
