-- InterviewReady schema.
-- Run the whole file in: Supabase dashboard > SQL Editor > New query > Run.
-- Safe to run again after changes.
--
-- Daily use, in the same SQL Editor:
--   select issue_code('Ali', '03001234567');   -- after you verify payment
--   select reset_code('ABCD-1234-EF56');       -- customer changed phone

-- ---------------------------------------------------------------- tables

create table if not exists public.access_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_name text not null,
  phone text not null,
  device_id uuid,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null,
  ip_hash text,
  name text not null,
  code_id uuid references public.access_codes(id),
  status text not null default 'started' check (status in ('started', 'finished')),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- AI quota stays reserved for this interview until then.
  held_until timestamptz not null,
  scoring_at timestamptz,
  finished_at timestamptz,
  total smallint check (total between 0 and 10),
  result jsonb
);
create index if not exists interviews_device on public.interviews (device_id);
create index if not exists interviews_ip on public.interviews (ip_hash, created_at);
create index if not exists interviews_held on public.interviews (held_until);

-- 'unclear' = ended without a score, so it doesn't use up the free interview.
alter table public.interviews drop constraint if exists interviews_status_check;
alter table public.interviews add constraint interviews_status_check
  check (status in ('started', 'finished', 'unclear'));

-- Transcripts only. Audio is never stored.
create table if not exists public.answers (
  interview_id uuid not null references public.interviews(id) on delete cascade,
  question smallint not null check (question between 1 and 5),
  transcript text,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (interview_id, question)
);

-- An empty transcript means the question was skipped as unclear.
alter table public.answers add column if not exists unclear_attempts smallint not null default 0;

create table if not exists public.events (
  id bigint generated always as identity primary key,
  type text not null check (type in ('started', 'finished', 'shared', 'clicked_pay', 'paid')),
  interview_id uuid references public.interviews(id) on delete set null,
  code_id uuid references public.access_codes(id) on delete set null,
  created_at timestamptz not null default now()
);

-- What each AI call really used.
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  interview_id uuid not null references public.interviews(id) on delete cascade,
  kind text not null check (kind in ('transcribe', 'score')),
  audio_seconds numeric not null default 0,
  tokens integer not null default 0,
  cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_created on public.ai_usage (created_at);

-- No policies: the browser can never read these tables.
alter table public.access_codes enable row level security;
alter table public.interviews enable row level security;
alter table public.answers enable row level security;
alter table public.events enable row level security;
alter table public.ai_usage enable row level security;

-- --------------------------------------------------------------- helpers

create or replace function public.pk_day_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;

-- Real usage since a time, plus full reservations for interviews in progress.
create or replace function public.ai_committed(p_since timestamptz, p_paid boolean, p_limits jsonb)
returns table (transcribe_requests numeric, audio_seconds numeric, score_requests numeric, score_tokens numeric, cost_usd numeric)
language sql stable set search_path = '' as $$
  with held as (
    select count(*) as n from public.interviews i
    where i.status = 'started' and i.held_until > now()
      and (p_paid is null or (i.code_id is not null) = p_paid)
  ), used as (
    select
      count(*) filter (where u.kind = 'transcribe') as tr,
      coalesce(sum(u.audio_seconds), 0) as audio,
      count(*) filter (where u.kind = 'score') as sr,
      coalesce(sum(u.tokens), 0) as tokens,
      coalesce(sum(u.cost_usd), 0) as cost
    from public.ai_usage u join public.interviews i on i.id = u.interview_id
    where u.created_at > p_since
      and not (i.status = 'started' and i.held_until > now())
      and (p_paid is null or (i.code_id is not null) = p_paid)
  )
  select
    used.tr + held.n * (p_limits->'need'->>'transcribeRequests')::numeric,
    used.audio + held.n * (p_limits->'need'->>'audioSeconds')::numeric,
    used.sr + held.n * (p_limits->'need'->>'scoreRequests')::numeric,
    used.tokens + held.n * (p_limits->'need'->>'scoreTokens')::numeric,
    used.cost + held.n * (p_limits->'need'->>'costUsd')::numeric
  from used, held
$$;

-- Is there room for one more FULL interview? Returns null, 'quota_today' or 'busy'.
create or replace function public.ai_blocked(p_paid boolean, p_limits jsonb) returns text
language plpgsql stable set search_path = '' as $$
declare
  need jsonb := p_limits->'need';
  day jsonb := p_limits->'day';
  hour_audio numeric := (p_limits->>'hourAudioSeconds')::numeric;
  c record;
  share numeric;
begin
  -- Pass 1: everyone together must fit the whole quota.
  -- Pass 2 (free users only): free usage must fit the part not kept for paid.
  for pass in 1..(case when p_paid then 1 else 2 end) loop
    share := case when pass = 1 then 1 else 1 - (p_limits->>'paidReserve')::numeric end;

    select * into c from public.ai_committed(
      now() - interval '24 hours', case when pass = 1 then null else false end, p_limits);
    if c.transcribe_requests + (need->>'transcribeRequests')::numeric > share * (day->>'transcribeRequests')::numeric
      or c.audio_seconds + (need->>'audioSeconds')::numeric > share * (day->>'audioSeconds')::numeric
      or c.score_requests + (need->>'scoreRequests')::numeric > share * (day->>'scoreRequests')::numeric
      or c.score_tokens + (need->>'scoreTokens')::numeric > share * (day->>'scoreTokens')::numeric
    then return 'quota_today'; end if;

    select * into c from public.ai_committed(
      now() - interval '1 hour', case when pass = 1 then null else false end, p_limits);
    if c.audio_seconds + (need->>'audioSeconds')::numeric > share * hour_audio
    then return 'busy'; end if;
  end loop;

  select * into c from public.ai_committed(public.pk_day_start(), p_paid, p_limits);
  if c.cost_usd + (need->>'costUsd')::numeric
     > (p_limits->'capUsd'->>(case when p_paid then 'paid' else 'free' end))::numeric
  then return 'quota_today'; end if;

  return null;
end $$;

-- --------------------------------------------- functions the server calls

create or replace function public.start_interview(
  p_device uuid, p_ip_hash text, p_name text, p_code text, p_limits jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code public.access_codes;
  v_interview public.interviews;
  v_paid boolean := p_code is not null;
  v_blocked text;
  v_hold interval := make_interval(mins => (p_limits->>'holdMinutes')::int);
begin
  -- One start at a time, so two people can't take the same last slot.
  perform pg_advisory_xact_lock(hashtext('interview-ready-start'));

  if v_paid then
    select * into v_code from public.access_codes
      where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
    if not found then return jsonb_build_object('error', 'code_invalid'); end if;
    if v_code.expires_at <= now() then return jsonb_build_object('error', 'code_expired'); end if;
    if v_code.device_id is not null and v_code.device_id <> p_device then
      return jsonb_build_object('error', 'code_other_device');
    end if;
  end if;

  if v_paid then
    if exists (select 1 from public.interviews
      where code_id = v_code.id and finished_at >= public.pk_day_start())
    then return jsonb_build_object('error', 'code_used_today'); end if;
  elsif exists (select 1 from public.interviews
      where device_id = p_device and code_id is null and status = 'finished')
  then return jsonb_build_object('error', 'free_used'); end if;

  -- Continue an unfinished interview instead of using another slot.
  select * into v_interview from public.interviews
    where device_id = p_device and status = 'started'
      and code_id is not distinct from v_code.id
      and created_at > now() - interval '48 hours'
    order by created_at desc limit 1;

  if v_interview.id is null and (select count(*) from public.interviews
      where ip_hash = p_ip_hash and created_at >= public.pk_day_start())
      >= (p_limits->>'ipPerDay')::int
  then return jsonb_build_object('error', 'ip_limit'); end if;

  if v_interview.id is null or v_interview.held_until <= now() then
    v_blocked := public.ai_blocked(v_paid, p_limits);
    if v_blocked is not null then return jsonb_build_object('error', v_blocked); end if;
  end if;

  if v_interview.id is null then
    insert into public.interviews (device_id, ip_hash, name, code_id, held_until)
      values (p_device, p_ip_hash, p_name, v_code.id, now() + v_hold)
      returning * into v_interview;
    insert into public.events (type, interview_id, code_id)
      values ('started', v_interview.id, v_code.id);
  else
    update public.interviews set name = p_name, held_until = now() + v_hold
      where id = v_interview.id;
  end if;

  if v_paid and v_code.device_id is null then
    update public.access_codes set device_id = p_device where id = v_code.id;
  end if;

  return jsonb_build_object(
    'interviewId', v_interview.id,
    'answered', coalesce((select jsonb_agg(question order by question) from public.answers
      where interview_id = v_interview.id and transcript is not null), '[]'::jsonb));
end $$;

-- Returns: ok | done | busy | expired | not_found | unclear_limit
create or replace function public.claim_answer(p_interview uuid, p_device uuid, p_question int)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_interview public.interviews;
  v_answer public.answers;
begin
  select * into v_interview from public.interviews
    where id = p_interview and device_id = p_device for update;
  if not found then return 'not_found'; end if;

  select * into v_answer from public.answers
    where interview_id = p_interview and question = p_question;
  if v_interview.status <> 'started' or v_answer.transcript is not null then return 'done'; end if;
  if v_interview.held_until <= now() then return 'expired'; end if;
  if v_answer.unclear_attempts >= 4 then return 'unclear_limit'; end if;
  if v_answer.claimed_at > now() - interval '90 seconds' then return 'busy'; end if;

  insert into public.answers (interview_id, question, claimed_at)
    values (p_interview, p_question, now())
    on conflict (interview_id, question) do update set claimed_at = now();
  return 'ok';
end $$;

create or replace function public.release_answer(p_interview uuid, p_question int) returns void
language sql security definer set search_path = '' as $$
  update public.answers set claimed_at = null
    where interview_id = p_interview and question = p_question
$$;

create or replace function public.save_answer(
  p_interview uuid, p_question int, p_transcript text, p_audio_seconds numeric, p_cost numeric
) returns void
language sql security definer set search_path = '' as $$
  update public.answers set transcript = p_transcript, claimed_at = null
    where interview_id = p_interview and question = p_question;
  insert into public.ai_usage (interview_id, kind, audio_seconds, cost_usd)
    values (p_interview, 'transcribe', p_audio_seconds, p_cost);
$$;

-- The recording couldn't be used: count the try and its cost, keep no text.
create or replace function public.mark_unclear(
  p_interview uuid, p_question int, p_audio_seconds numeric, p_cost numeric
) returns void
language sql security definer set search_path = '' as $$
  update public.answers set claimed_at = null, unclear_attempts = unclear_attempts + 1
    where interview_id = p_interview and question = p_question;
  insert into public.ai_usage (interview_id, kind, audio_seconds, cost_usd)
    values (p_interview, 'transcribe', p_audio_seconds, p_cost);
$$;

-- Skips an unclear question. A second skip means 4 clear answers are no longer
-- possible, so the interview ends without a score. Returns: ok | ended | expired | not_found
create or replace function public.skip_answer(p_interview uuid, p_device uuid, p_question int)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_interview public.interviews;
begin
  select * into v_interview from public.interviews
    where id = p_interview and device_id = p_device for update;
  if not found then return 'not_found'; end if;
  if v_interview.status = 'unclear' then return 'ended'; end if;
  if v_interview.status = 'finished' then return 'ok'; end if;
  if v_interview.held_until <= now() then return 'expired'; end if;

  insert into public.answers (interview_id, question, transcript)
    values (p_interview, p_question, '')
    on conflict (interview_id, question) do update set transcript = '', claimed_at = null
    where public.answers.transcript is null;

  if (select count(*) from public.answers
      where interview_id = p_interview and transcript = '') >= 2 then
    update public.interviews set status = 'unclear' where id = p_interview;
    return 'ended';
  end if;
  return 'ok';
end $$;

-- Returns state: ok (with answers) | finished (with result) | busy | incomplete
--                | expired | not_found | failed | unclear (fewer than 4 clear answers)
create or replace function public.claim_scoring(p_interview uuid, p_device uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_interview public.interviews;
  v_answers jsonb;
begin
  select * into v_interview from public.interviews
    where id = p_interview and device_id = p_device for update;
  if not found then return jsonb_build_object('state', 'not_found'); end if;
  if v_interview.status = 'finished' then
    return jsonb_build_object('state', 'finished', 'result', v_interview.result);
  end if;

  if v_interview.status = 'unclear' then return jsonb_build_object('state', 'unclear'); end if;

  select jsonb_agg(transcript order by question) into v_answers from public.answers
    where interview_id = p_interview and transcript is not null;
  if coalesce(jsonb_array_length(v_answers), 0) < 5 then
    return jsonb_build_object('state', 'incomplete');
  end if;
  if v_interview.held_until <= now() then return jsonb_build_object('state', 'expired'); end if;
  if v_interview.scoring_at > now() - interval '90 seconds' then
    return jsonb_build_object('state', 'busy');
  end if;
  -- Stops endless retries from spending money (2 calls per attempt).
  if (select count(*) from public.ai_usage where interview_id = p_interview and kind = 'score') >= 6 then
    return jsonb_build_object('state', 'failed');
  end if;

  update public.interviews set scoring_at = now() where id = p_interview;
  return jsonb_build_object('state', 'ok', 'answers', v_answers);
end $$;

create or replace function public.release_scoring(p_interview uuid) returns void
language sql security definer set search_path = '' as $$
  update public.interviews set scoring_at = null where id = p_interview
$$;

create or replace function public.save_score_usage(p_interview uuid, p_tokens int, p_cost numeric)
returns void
language sql security definer set search_path = '' as $$
  insert into public.ai_usage (interview_id, kind, tokens, cost_usd)
    values (p_interview, 'score', p_tokens, p_cost)
$$;

create or replace function public.finish_interview(p_interview uuid, p_total int, p_result jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.interviews
    set status = 'finished', finished_at = now(), scoring_at = null, total = p_total, result = p_result
    where id = p_interview and status = 'started';
  if found then
    insert into public.events (type, interview_id, code_id)
      select 'finished', id, code_id from public.interviews where id = p_interview;
  end if;
end $$;

-- Links the event to the device's latest interview. Capped so it can't be spammed.
create or replace function public.track_event(p_device uuid, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_interview public.interviews;
begin
  if p_type not in ('shared', 'clicked_pay') then return; end if;
  select * into v_interview from public.interviews
    where device_id = p_device order by created_at desc limit 1;
  if not found then return; end if;
  if (select count(*) from public.events where interview_id = v_interview.id) >= 20 then return; end if;
  insert into public.events (type, interview_id, code_id)
    values (p_type, v_interview.id, v_interview.code_id);
end $$;

-- ---------------------------------------- functions you run by hand

create or replace function public.issue_code(p_name text, p_phone text) returns text
language plpgsql set search_path = '' as $$
declare
  v_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_id uuid;
begin
  insert into public.access_codes (code, customer_name, phone)
    values (v_code, p_name, p_phone) returning id into v_id;
  insert into public.events (type, code_id) values ('paid', v_id);
  return substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
end $$;

create or replace function public.reset_code(p_code text) returns text
language plpgsql set search_path = '' as $$
begin
  update public.access_codes set device_id = null
    where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
  if not found then return 'Code not found'; end if;
  return 'Done. The next device to use this code will own it.';
end $$;

-- ------------------------------------------------- 30-day deletion

create or replace function public.purge_old_data() returns void
language sql set search_path = '' as $$
  delete from public.answers where created_at < now() - interval '30 days';
  -- The result quotes the candidate, so it goes too. The row itself stays
  -- (without name or IP) so the one-free-interview rule still works.
  update public.interviews set name = '', ip_hash = null, result = null
    where created_at < now() - interval '30 days'
      and (name <> '' or ip_hash is not null or result is not null);
$$;

-- ------------------------------------------------------ permissions

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'pk_day_start', 'ai_committed', 'ai_blocked', 'start_interview', 'claim_answer',
      'release_answer', 'save_answer', 'mark_unclear', 'skip_answer', 'claim_scoring',
      'release_scoring', 'save_score_usage', 'finish_interview', 'track_event', 'issue_code', 'reset_code', 'purge_old_data')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.sig);
    if f.proname in ('start_interview', 'claim_answer', 'release_answer', 'save_answer',
      'mark_unclear', 'skip_answer', 'claim_scoring', 'release_scoring', 'save_score_usage', 'finish_interview', 'track_event')
    then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;

-- Runs the deletion every night at 21:00 UTC (2am in Pakistan).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('interview-ready-purge', '0 21 * * *', 'select public.purge_old_data()');
  else
    raise warning 'pg_cron is not available: transcripts will NOT be deleted automatically';
  end if;
end $$;
