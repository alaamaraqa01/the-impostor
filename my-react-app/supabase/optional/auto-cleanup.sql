-- OPTIONAL. Every hour, permanently deletes rooms that had no activity for 24 hours.
-- First enable Cron: Dashboard -> Integrations -> Cron. Running this again only updates the schedule.
SELECT cron.schedule('impostor-cleanup', '17 * * * *', $$SELECT public.cleanup_stale_rooms()$$);

-- Check:  SELECT jobname, schedule, active FROM cron.job;
-- Undo:   SELECT cron.unschedule('impostor-cleanup');
