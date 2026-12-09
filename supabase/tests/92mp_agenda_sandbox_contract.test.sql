-- Disposable regression: Mercado Pago receipts must not confirm a lesson or alter its agenda hold.
\set ON_ERROR_STOP on
begin;
do $$
declare
  b public.bookings; fixture uuid; meeting uuid; starts timestamptz;
  receipt jsonb; ref uuid; value_cents integer;
  other_meeting constant uuid := '00000000-0000-4000-8000-000000000091';
begin
  select * into strict b from public.bookings
    where instructor_id is not null and not is_test order by code limit 1;
  starts := date_trunc('day', now()) + interval '95 days 13 hours';
  perform public.assert_instructor_slot_free(b.instructor_id,other_meeting,starts,60);
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-AGENDA-V1',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',true,'awaiting_payment')
    returning id,total_cents into fixture,value_cents;
  insert into public.booking_meetings(booking_id,position,starts_at,minutes)
    values(fixture,1,starts,30) returning id into meeting;
  assert public.vento_claim_mercadopago_checkout(fixture,b.student_id,'sandbox',1) is null,
    'incomplete agenda cannot start sandbox checkout';
  update public.booking_meetings set minutes=60 where id=meeting;
  receipt := public.vento_claim_mercadopago_checkout(fixture,b.student_id,'sandbox',1);
  ref := (receipt->>'reference')::uuid;
  assert receipt->>'claimed' = 'true' and ref is not null, 'fixture must open exactly one checkout';
  update public.vento_mercadopago_checkouts set status='pending',link_id='91-mp-test-pref' where reference=ref;
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','91-mp-test-pref','910001',value_cents,
     'pix',1,clock_timestamp())='paid', 'sandbox receipt should be recorded';
  assert (select status='awaiting_payment' from public.bookings where id=fixture), 'sandbox did not confirm the lesson';
  assert (select starts_at=starts and status='scheduled' from public.booking_meetings where id=meeting),
    'receipt did not move or cancel the meeting';
  begin
    perform public.assert_instructor_slot_free(b.instructor_id,other_meeting,starts,60);
    raise exception 'active booking lost its agenda hold';
  exception when sqlstate '23P01' then null;
  end;
  -- Use the ordinary cancellation state, never rewrite a frozen snapshot or its clock.
  update public.bookings set status='cancelled',cancelled_at=clock_timestamp() where id=fixture;
  perform public.assert_instructor_slot_free(b.instructor_id,other_meeting,starts,60);
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','91-mp-test-pref','910001',value_cents,
     'pix',1,clock_timestamp())='paid', 'replayed receipt returns the same result';
  assert (select status='cancelled' from public.bookings where id=fixture), 'replay did not revive the cancelled lesson';
  perform public.assert_instructor_slot_free(b.instructor_id,other_meeting,starts,60);
end $$;
rollback;
