# InterviewReady

AI mock interviews for junior call-centre applicants in Pakistan. The full
requirements are in `brief.md`.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Groq key, `SUPABASE_URL`,
   `SUPABASE_SECRET_KEY`, `IP_HASH_SECRET` and `NEXT_PUBLIC_WHATSAPP_NUMBER`.
3. In the Supabase dashboard open **SQL Editor > New query**, paste all of
   `supabase/schema.sql` and press **Run**. It is safe to run again.
4. Check nightly deletion is scheduled: `select jobname, schedule from cron.job;`
   should list `interview-ready-purge`.

`npm run dev` works on this computer. After changing the WhatsApp number, run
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
