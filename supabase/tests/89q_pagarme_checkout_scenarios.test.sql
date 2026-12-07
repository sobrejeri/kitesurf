-- V1 checkout scenarios; disposable database only, no gateway/network calls.
\set ON_ERROR_STOP on
begin;
do $$
declare fixture public.bookings; booking uuid; ref uuid; amount int; original_queue bigint; v_due timestamptz;
  scenario record; receipt text;
begin
  select * into strict fixture from public.bookings where instructor_id is not null and not is_test order by code limit 1;
  select queue_position into strict original_queue from public.instructors where id=fixture.instructor_id;

  for scenario in select * from (values
    (1,'PIX','pix',1,'sandbox'),
    (2,'AVISTA','credit_card',1,'sandbox'),
    (3,'PARCELADO','credit_card',2,'sandbox'),
    (4,'ATRASADO','pix',1,'live')
  ) as s(n,tag,method,installments,mode) loop
    insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
      total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,created_at)
    values('PAGARME-V1-'||scenario.tag,fixture.student_id,fixture.instructor_id,fixture.price_version_id,
      fixture.beach_id,fixture.level,fixture.language,1,fixture.hourly_rate_cents,fixture.hourly_rate_cents,
      0,0,fixture.hourly_rate_cents,'1234',clock_timestamp()-case when scenario.mode='live'
        then interval '11 minutes' else interval '0 minutes' end)
    returning id,total_cents,created_at+interval '10 minutes' into booking,amount,v_due;
    insert into public.booking_meetings(booking_id,position,starts_at,minutes)
    values(booking,1,now()+make_interval(days=>170+scenario.n),60);

    if scenario.mode='live' then
      -- Seed a historical pending receipt in this disposable transaction.
      -- The booking itself is never updated to falsify its frozen creation time.
      update public.vento_checkout_gate set live_enabled=true;
      assert v_due<clock_timestamp(), 'fixture must be beyond the reservation deadline';
      insert into public.vento_pagarme_checkouts(booking_id,mode,amount_cents,max_installments,status,created_at,expires_at)
      values(booking,'live',amount,3,'pending',v_due-interval '9 minutes',v_due-interval '2 minutes')
      returning reference into ref;
    else
      ref:=(public.vento_claim_pagarme_checkout(booking,fixture.student_id,scenario.mode,3)->>'reference')::uuid;
      assert ref is not null, 'eligible checkout was not claimed';
      update public.vento_pagarme_checkouts set status='pending' where reference=ref;
    end if;
    receipt:=public.vento_settle_pagarme_checkout(ref,scenario.mode,'or_V1'||scenario.tag,'ch_V1'||scenario.tag,
      amount,scenario.method,scenario.installments,clock_timestamp());
    assert receipt=case when scenario.mode='sandbox' then 'paid' else 'review' end, 'incorrect receipt state';
    assert (select status='awaiting_payment' from public.bookings where id=booking),
      'sandbox or late receipt must not confirm the booking';
    assert (select method=scenario.method and installments=scenario.installments and amount_cents=amount
      and (scenario.mode='sandbox' or review_reason='booking_not_confirmable')
      from public.vento_pagarme_checkouts where reference=ref), 'receipt evidence was not preserved';
    assert public.vento_settle_pagarme_checkout(ref,scenario.mode,'or_V1'||scenario.tag,'ch_V1'||scenario.tag,
      amount,scenario.method,scenario.installments,clock_timestamp())=receipt, 'retry must preserve result';
    assert (select queue_position from public.instructors where id=fixture.instructor_id)=original_queue,
      'sandbox or late receipt must not rotate the queue';
  end loop;
end $$;
rollback;
select 'PASS: Vento V1 sandbox Pix/1x/2x and late Pix reviewed exactly once' as result;
