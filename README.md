# InterviewReady

AI mock interviews for junior call-centre applicants in Pakistan. The full
requirements are in `brief.md`.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Groq key, `SUPABASE_URL`,
   `SUPABASE_SECRET_KEY`, `IP_HASH_SECRET` and `NEXT_PUBLIC_CONTACT_EMAIL`.
3. In the Supabase dashboard open **SQL Editor > New query**, paste all of
   `supabase/schema.sql` and press **Run**. It is safe to run again.
4. Check nightly deletion is scheduled: `select jobname, schedule from cron.job;`
   should list `interview-ready-purge`.

`npm run dev` works on this computer. After changing the contact email, run
`npm run build` again: it is built into the page.

## Open it on a phone (HTTPS)

Phones only allow the mic over HTTPS, so use a temporary Cloudflare address:

1. Once: `winget install --id Cloudflare.cloudflared`, then open a new terminal.
2. Terminal 1: `npm run build`, then `npm start`
3. Terminal 2: `cloudflared tunnel --url http://localhost:3000`
4. Open the `https://....trycloudflare.com` address it prints on the phone.

Anyone with that address can use the app and your Groq quota. Press Ctrl+C in
both terminals when finished.

## Access codes

In the Supabase SQL Editor, after verifying a payment:

```sql
select issue_code('Ali', '03001234567');  -- returns the code, logs "paid"
select reset_code('ABCD-1234-EF56');      -- customer changed phone
```

## Where things are

- `components/`: plain visual components, no logic. Safe to redesign.
- `hooks/`: `useInterview` (the flow), `useRecorder` (the mic)
- `lib/`: prompt, questions, scoring, limits, messages. `lib/ai.ts` is the only
  file that knows about the AI provider.
- `supabase/schema.sql`: tables, limits, access codes, 30-day deletion

IP limits trust the `x-forwarded-for` header, which Vercel sets itself. On
another host, check that visitors can't fake it.

## Compare the transcription models

Put recordings in `test-audio/` (ignored by git), optionally with `ali.txt`
beside `ali.m4a` holding exactly what was said. Then run
`npm run test:transcribe`, or add `-- --language=en` or `-- --language=ur`.

## Checks

`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`

## Verify the live database and transcript deletion

The app's service key can exercise its interview functions, but cannot query the
private `cron` schema or administer the database. Do not expose `cron` through
the Data API to work around that boundary.

1. Select the same Supabase project configured by `SUPABASE_URL`.
2. In **SQL Editor > New query**, run `supabase/schema.sql` if app tables are missing. Then run `notify pgrst, 'reload schema';` to refresh the API schema cache.
3. Run `supabase/verify-retention.sql`. Expect one active job named
   `interview-ready-purge`, schedule `0 21 * * *`, and command
   `select public.purge_old_data()`.
4. If `cron` is missing, or the job is missing, inactive, or has the wrong schedule,
   run `supabase/enable-retention.sql` and verify its final result.
5. In **Integrations > Cron > Jobs**, inspect the job's run history after its next
   run. It runs at 21:00 UTC / 02:00 Pakistan time and removes transcripts older
   than 30 days. The function also removes names, IP hashes and quoted results
   from old interviews, while preserving anonymous usage-limit records.

These are the documented [Supabase Cron steps](https://supabase.com/docs/guides/cron/quickstart).
To exercise only synthetic live rows and clean them up, run
`node --conditions=react-server scripts/check-live.mjs`. It never calls the AI
provider or prints credentials, contact addresses, or candidate answers.

## Preview status monitoring

For phone tests, run the production app on localhost port 3001 and
`node scripts/preview-proxy.mjs` on localhost port 3002. Point the HTTPS tunnel
at port 3002. The proxy logs only API path, method, status, duration, and time;
it never reads or stores request or response bodies, cookies, IPs, or answers.
The app also strips provider messages from error logs because providers may
include candidate text in their error responses.

## Unclear answers

- `lib/clarity.ts` decides whether an answer is clear, using the volume measured
  on the phone and Whisper's `no_speech_prob` and `avg_logprob`. The thresholds
  are at the top of the file.
- After two failed tries the user can skip a question. One skip still gives a
  score. A second skip ends the interview with no score and doesn't use it up.
- This needs the current `supabase/schema.sql`. If you ran an older version, run
  the whole file again: it upgrades the tables and keeps your data.
