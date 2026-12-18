-- Only the database scheduler owner may run this job. Installation schedules nothing.
begin;
create function public.run_queue_expiry_since(p_activation timestamptz, p_limit integer default 50)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  candidate record;
  processed integer := 0;
begin
  if p_activation is null or not isfinite(p_activation) or p_activation > now()
     or p_limit is null or p_limit not between 1 and 500 then
    raise exception 'Invalid queue activation or limit' using errcode='22023';
  end if;
  for candidate in
    select q.id from public.instructor_requests q
    where q.status='searching' and q.created_at between p_activation and now()
      and (q.expires_at <= now() or exists (
        select 1 from public.instructor_offers o where o.request_id=q.id
        and o.status in ('offered','suggested') and o.expires_at <= now()
      ))
    order by q.expires_at,q.id
    limit p_limit for update of q skip locked
  loop
    perform public.advance_instructor_offer(candidate.id);
    processed := processed + 1;
  end loop;
  return processed;
end $$;
revoke all on function public.run_queue_expiry_since(timestamptz,integer) from public,anon,authenticated;
do $$
begin
  if to_regrole('service_role') is not null then
    revoke all on function public.run_queue_expiry_since(timestamptz,integer) from service_role;
  end if;
end $$;
commit;
