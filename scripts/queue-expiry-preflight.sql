-- READ ONLY: queue expiry and offline-advancement readiness; no customer identifiers.
-- Execute manually in the VentoKite Supabase SQL editor, never as a scheduler.
SELECT
  EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') AS pg_cron_installed,
  to_regclass('cron.job') IS NOT NULL AS cron_job_available,
  to_regprocedure('public.advance_instructor_offer(uuid)') IS NOT NULL AS advance_rpc_available,
  (SELECT count(*) FROM public.instructor_offers
   WHERE status = 'offered' AND expires_at < now()) AS overdue_offered_offers,
  (SELECT count(*) FROM public.instructor_requests
   WHERE status = 'searching' AND expires_at < now()) AS overdue_searches,
  to_regprocedure('public.run_queue_expiry_since(timestamptz,integer)') IS NOT NULL AS scoped_job_available,
  (SELECT count(*) FROM public.instructor_requests q WHERE q.status='searching' AND
    (q.expires_at<=now() OR EXISTS (SELECT 1 FROM public.instructor_offers o WHERE o.request_id=q.id
      AND o.status IN ('offered','suggested') AND o.expires_at<=now()))) AS affected_distinct_requests,
  (SELECT count(*) FROM public.profiles WHERE role = 'instructor') AS instructor_profiles;
