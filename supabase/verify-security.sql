-- Run in Supabase > SQL Editor as postgres. Metadata only, no candidate data.
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as policy_count
from pg_class c
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and c.relname in ('access_codes','interviews','answers','events','ai_usage')
order by c.relname;
-- Expect 5 rows, each rls_enabled=true and policy_count=0.

select p.proname as function_name,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in (
  'pk_day_start','ai_committed','ai_blocked','start_interview','claim_answer',
  'release_answer','save_answer','mark_unclear','skip_answer','claim_scoring','release_scoring','save_score_usage',
  'finish_interview','track_event','issue_code','reset_code','purge_old_data')
order by p.proname;
-- Expect 17 rows; both permission columns must be false for every row.

select rolname, rolbypassrls
from pg_roles where rolname in ('anon','authenticated');
-- Both roles must have rolbypassrls=false.
