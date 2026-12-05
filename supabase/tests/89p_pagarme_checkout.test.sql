-- Disabled-by-default gateway, service-only operations, sandbox isolation and verified live settlement.
\set ON_ERROR_STOP on
begin;
do $$
declare b public.bookings; b_id uuid; q jsonb; ref uuid; amt integer;
  other uuid; previous_position bigint; settled_position bigint;
begin
  assert not has_table_privilege('authenticated','public.vento_pagarme_checkouts','SELECT');
  assert not has_table_privilege('anon','public.vento_checkout_gate','SELECT');
  assert not has_function_privilege('authenticated','public.vento_claim_pagarme_checkout(uuid,uuid,text,integer)','EXECUTE');
  assert not has_function_privilege('anon','public.vento_settle_pagarme_checkout(uuid,text,text,text,integer,text,integer,timestamptz)','EXECUTE');
  select * into strict b from public.bookings where instructor_id is not null and not is_test order by code limit 1;
  select id into strict other from public.profiles where role='student' and id<>b.student_id order by id limit 1;
  -- Fresh explicit fixture, not the pre-existing booking.
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code)
    values('PAGARME-TEST-V1',b.student_id,b.instructor_id,b.price_version_id,b.beach,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234')
    returning id,total_cents into b_id,amt;
  insert into public.booking_meetings(booking_id,position,starts_at,minutes)
    values(b_id,1,(now()+interval '100 days'),60);
  assert public.vento_claim_pagarme_checkout(b_id,other,'sandbox',3) is null, 'ownership';
  assert public.vento_claim_pagarme_checkout(b_id,b.student_id,'live',3) is null, 'live gate default';
  q:=public.vento_claim_pagarme_checkout(b_id,b.student_id,'sandbox',3);
  ref:=(q->>'reference')::uuid;
  assert q->>'claimed'='true' and (q->>'amount')::int=amt and ref is not null, 'snapshot';
  assert public.vento_claim_pagarme_checkout(b_id,b.student_id,'sandbox',3)->>'claimed'='false', 'one claim';
  update public.vento_pagarme_checkouts set status='pending' where reference=ref;
  assert public.vento_settle_pagarme_checkout(ref,'sandbox','or_Sandbox','ch_Sandbox',amt+1,'pix',1,clock_timestamp())='conflict';
  assert public.vento_settle_pagarme_checkout(ref,'sandbox','or_Sandbox','ch_Sandbox',amt,'pix',1,clock_timestamp())='paid';
  assert (select status='awaiting_payment' from public.bookings where id=b_id), 'sandbox must not confirm the class';
  update public.vento_checkout_gate set live_enabled=true;
  begin
    update public.bookings set status='confirmed',is_test=true where id=b_id;
    raise exception 'Unpaid confirmation was accepted';
  exception when sqlstate '55000' then null; end;
  q:=public.vento_claim_pagarme_checkout(b_id,b.student_id,'live',3);
  ref:=(q->>'reference')::uuid;
  assert q->>'claimed'='true' and ref is not null;
  update public.vento_pagarme_checkouts set status='pending' where reference=ref;
  assert public.vento_settle_pagarme_checkout(ref,'live','or_LiveOrder','ch_LiveCharge',amt,'credit_card',4,clock_timestamp())='conflict';
  select queue_position into previous_position from public.instructors where id=b.instructor_id;
  assert public.vento_settle_pagarme_checkout(ref,'live','or_LiveOrder','ch_LiveCharge',amt,'credit_card',3,clock_timestamp())='paid';
  assert (select status='confirmed' and not is_test from public.bookings where id=b_id), 'verified receipt confirms exactly the intended reservation';
  select queue_position into settled_position from public.instructors where id=b.instructor_id;
  assert settled_position>previous_position;
  assert public.vento_settle_pagarme_checkout(ref,'live','or_LiveOrder','ch_LiveCharge',amt,'credit_card',3,clock_timestamp())='paid';
  assert (select queue_position from public.instructors where id=b.instructor_id)=settled_position, 'replay must not rotate queue twice';
end $$;
rollback;
select 'PASS: isolated Pagar.me ledger, permission gates, sandbox isolation, live confirmation and replay' as result;
