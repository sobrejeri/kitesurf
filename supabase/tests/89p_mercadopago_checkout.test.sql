\set ON_ERROR_STOP on
begin;
do $$
declare b public.bookings; b_id uuid; q jsonb; ref uuid; amt integer;
  other uuid;
begin
  assert not has_table_privilege('authenticated','public.vento_mercadopago_checkouts','SELECT');
  assert not has_function_privilege('authenticated','public.vento_claim_mercadopago_checkout(uuid,uuid,text,integer)','EXECUTE');
  assert not has_function_privilege('anon','public.vento_settle_mercadopago_checkout(uuid,text,text,text,integer,text,integer,timestamptz)','EXECUTE');
  select * into strict b from public.bookings where instructor_id is not null and not is_test order by code limit 1;
  select id into strict other from public.profiles where role='student' and id<>b.student_id order by id limit 1;
  assert public.vento_claim_mercadopago_checkout(b.id,b.student_id,'sandbox',1) is null;
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-TEST-V1',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',true,'awaiting_payment')
    returning id,total_cents into b_id,amt;
  assert public.vento_claim_mercadopago_checkout(b_id,other,'sandbox',1) is null;
  q:=public.vento_claim_mercadopago_checkout(b_id,b.student_id,'sandbox',1);
  ref:=(q->>'reference')::uuid;
  assert q->>'claimed'='true' and (q->>'amount')::int=amt and ref is not null;
  assert public.vento_claim_mercadopago_checkout(b_id,b.student_id,'sandbox',1)->>'claimed'='false';
  update public.vento_mercadopago_checkouts set status='pending',link_id='1234-testpref' where reference=ref;
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','9999-wrongpref','123456',amt,'pix',1,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','1234-testpref','123456',amt+1,'pix',1,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','1234-testpref','123456',amt,'credit_card',2,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','1234-testpref','123456',amt,'pix',1,clock_timestamp())='paid';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','1234-testpref','123456',amt,'pix',1,clock_timestamp())='paid';
  assert (select status='awaiting_payment' from public.bookings where id=b_id);
  insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,
    total_hours,hourly_rate_cents,total_cents,partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
    values('MP-TEST-V2',b.student_id,b.instructor_id,b.price_version_id,b.beach_id,b.level,b.language,
      1,b.hourly_rate_cents,b.hourly_rate_cents,0,0,b.hourly_rate_cents,'1234',true,'awaiting_payment')
    returning id,total_cents into b_id,amt;
  assert public.vento_claim_mercadopago_checkout(b_id,other,'sandbox',12) is null;
  q:=public.vento_claim_mercadopago_checkout(b_id,b.student_id,'sandbox',12);
  ref:=(q->>'reference')::uuid;
  assert q->>'claimed'='true' and (q->>'amount')::int=amt and ref is not null;
  assert public.vento_claim_mercadopago_checkout(b_id,b.student_id,'sandbox',12)->>'claimed'='false';
  update public.vento_mercadopago_checkouts set status='pending',link_id='5678-testpref' where reference=ref;
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','9999-wrongpref','777888',amt,'pix',1,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','5678-testpref','777888',amt+1,'pix',1,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','5678-testpref','777888',amt,'credit_card',13,clock_timestamp())='conflict';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','5678-testpref','777888',amt,'credit_card',6,clock_timestamp())='paid';
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','5678-testpref','777888',amt,'credit_card',6,clock_timestamp())='paid';
  assert (select status='awaiting_payment' from public.bookings where id=b_id);
  assert (select installments=6 and method='credit_card' from public.vento_mercadopago_checkouts where reference=ref);
  assert public.vento_settle_mercadopago_checkout(ref,'sandbox','5678-testpref','777888',amt,'credit_card',3,clock_timestamp())='conflict';
end $$;
rollback;
