-- READ ONLY: queue expiry and offline-advancement readiness; no customer identifiers.
-- Execute manually in the VentoKite Supabase SQL editor, never as a scheduler.
BEGIN READ ONLY;

SELECT
  EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') AS pg_cron_installed,
  to_regclass('cron.job') IS NOT NULL AS cron_job_available,
  to_regprocedure('public.advance_instructor_offer(uuid)') IS NOT NULL AS advance_rpc_available,
  to_regprocedure('public.run_expiry_jobs()') IS NOT NULL AS offline_executor_available,
  to_regprocedure('public.expire_meeting_change_requests()') IS NOT NULL AS meeting_change_expiry_available,
  to_regprocedure('public.expire_balance_meeting_requests()') IS NOT NULL AS balance_expiry_available,
  (SELECT count(*) FROM public.instructor_offers
   WHERE status IN ('offered', 'suggested') AND expires_at <= now()) AS overdue_live_offers,
  (SELECT count(*) FROM public.instructor_requests
   WHERE status = 'searching' AND expires_at <= now()) AS overdue_searches,
  (SELECT count(*) FROM public.profiles WHERE role = 'instructor') AS instructor_profiles;

ROLLBACK;
