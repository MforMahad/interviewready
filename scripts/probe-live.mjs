import env from "@next/env";
import { createClient } from "@supabase/supabase-js";
env.loadEnvConfig(process.cwd());
const required = [
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "NEXT_PUBLIC_CONTACT_EMAIL",
];
console.log(
  JSON.stringify({
    missing: required.filter((name) => !process.env[name]?.trim()),
  }),
);
try {
  const db = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  for (const table of [
    "access_codes",
    "interviews",
    "answers",
    "events",
    "ai_usage",
  ]) {
    const { error, status } = await db.from(table).select("*").limit(0);
    console.log(
      JSON.stringify({ table, status, ok: !error, code: error?.code }),
    );
  }
  const { error, status } = await db
    .schema("cron")
    .from("job")
    .select("jobname,schedule,command,active")
    .eq("jobname", "interview-ready-purge");
  console.log(
    JSON.stringify({
      check: "cron-visibility",
      status,
      ok: !error,
      code: error?.code,
    }),
  );
} catch {
  console.log("Connection check failed; details withheld.");
  process.exitCode = 1;
}
