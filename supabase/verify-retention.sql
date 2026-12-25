-- Run in Supabase > SQL Editor as the postgres role.
-- Inspect first; this query does not delete any data.
select jobname, schedule, command, active
from cron.job
where jobname = 'interview-ready-purge';

-- Expected: active=true, schedule='0 21 * * *',
-- command='select public.purge_old_data()'. This is 2am in Pakistan.
