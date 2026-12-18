-- Explicit operator action in an isolated deployment only. Never part of migrations.
-- Check scripts/queue-expiry-preflight.sql and the active scheduler list first.
-- Requires a preinstalled pg_cron. Run as the migration owner.
begin;
do $$
declare activated_at timestamptz;
begin
  if current_setting('vento.enable_scoped_queue',true) is distinct from 'confirmed' then
    raise exception 'Activation not requested';
  end if;
  perform pg_advisory_xact_lock(hashtext('vento-queue-scheduler'));
  if exists(select 1 from cron.job where jobname='vento-queue-since'
      or (active and command ~* '(run_expiry_jobs|run_queue_expiry_job|advance_instructor_offer|run_queue_expiry_since)')) then
    raise exception 'Review existing queue jobs before activation';
  end if;
  activated_at := clock_timestamp();
  perform cron.schedule('vento-queue-since','* * * * *',
    format('select public.run_queue_expiry_since(%L::timestamptz,50)', activated_at));
  raise notice 'Queue activation boundary %',activated_at;
end $$;
commit;
-- To disable: select cron.unschedule('vento-queue-since');
-- Re-enabling with a new cutoff skips requests created while disabled. Reconcile first.
