-- Run in Supabase > SQL Editor as postgres if the job is missing or inactive.
create extension if not exists pg_cron;
select cron.schedule(
  'interview-ready-purge',
  '0 21 * * *',
  'select public.purge_old_data()'
);
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'interview-ready-purge'),
  active := true
);
select jobname, schedule, command, active
from cron.job
where jobname = 'interview-ready-purge';
