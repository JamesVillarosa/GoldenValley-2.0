-- The "gv-alarm" job runs every 2 seconds and pg_cron logs every run
-- (43,200 rows a day) without ever deleting them. The disk filled up and
-- Postgres could not start on 2026-12-30. Empty the log, then trim it daily.

-- Supabase switches a full database to read-only; allow this session to write.
set session characteristics as transaction read write;

-- truncate, not delete: it returns the space to the disk at once.
truncate cron.job_run_details;

-- 18:00 UTC = 2:00 am Manila.
select cron.schedule(
  'gv-cron-log-cleanup',
  '0 18 * * *',
  $job$ delete from cron.job_run_details where start_time < now() - interval '1 day' $job$
);
