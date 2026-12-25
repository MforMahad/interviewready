import env from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import { getLimits } from "../lib/limits.ts";
env.loadEnvConfig(process.cwd());
const tables = ["access_codes", "interviews", "answers", "events", "ai_usage"];
const report = { checks: [], cleanup: false, cron: "not_exposed_to_data_api" };
const device = randomUUID(),
  otherDevice = randomUUID(),
  codeId = randomUUID();
const marker = `UIAUDIT${randomUUID().replaceAll("-", "").toUpperCase()}`;
let interviewId;
let seeded = false;
let db;
class AuditFailure extends Error {
  constructor(step, code) {
    super(step);
    this.code = code;
  }
}
function check(condition, step) {
  if (!condition) throw new AuditFailure(step, "unexpected_result");
  report.checks.push(step);
}
async function query(step, promise) {
  const response = await promise;
  if (response.error)
    throw new AuditFailure(
      step,
      response.error.code || `HTTP_${response.status}`,
    );
  return response.data;
}
try {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)
    throw new AuditFailure("configuration", "missing");
  db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  for (const table of tables)
    await query(`table_${table}`, db.from(table).select("*").limit(0));
  report.checks.push("all_five_tables_exist");
  await query(
    "seed_access_code",
    db
      .from("access_codes")
      .insert({
        id: codeId,
        code: marker,
        customer_name: marker,
        phone: "SYNTHETIC-TEST",
      }),
  );
  seeded = true;
  const startArgs = {
    p_device: device,
    p_ip_hash: marker,
    p_name: "Synthetic verification",
    p_code: marker,
    p_limits: getLimits(),
  };
  const started = await query(
    "start_interview",
    db.rpc("start_interview", startArgs),
  );
  check(Boolean(started?.interviewId), "start_interview");
  interviewId = started.interviewId;
  check(
    (await query("resume_interview", db.rpc("start_interview", startArgs)))
      .interviewId === interviewId,
    "resume_same_interview",
  );
  check(
    (await query(
      "wrong_device",
      db.rpc("claim_answer", {
        p_interview: interviewId,
        p_device: otherDevice,
        p_question: 1,
      }),
    )) === "not_found",
    "wrong_device_rejected",
  );
  check(
    (
      await query(
        "incomplete_scoring",
        db.rpc("claim_scoring", { p_interview: interviewId, p_device: device }),
      )
    ).state === "incomplete",
    "incomplete_scoring_rejected",
  );
  for (let n = 1; n <= 5; n++) {
    const args = { p_interview: interviewId, p_device: device, p_question: n };
    check(
      (await query("claim_answer", db.rpc("claim_answer", args))) === "ok",
      `claim_answer_${n}`,
    );
    if (n === 1) {
      check(
        (await query("busy_answer", db.rpc("claim_answer", args))) === "busy",
        "answer_lock",
      );
      await query(
        "release_answer",
        db.rpc("release_answer", { p_interview: interviewId, p_question: n }),
      );
      check(
        (await query("reclaim_answer", db.rpc("claim_answer", args))) === "ok",
        "release_answer",
      );
    }
    await query(
      "save_answer",
      db.rpc("save_answer", {
        p_interview: interviewId,
        p_question: n,
        p_transcript: `Synthetic test answer ${n}.`,
        p_audio_seconds: 0,
        p_cost: 0,
      }),
    );
    check(
      (await query("saved_answer", db.rpc("claim_answer", args))) === "done",
      `save_answer_${n}`,
    );
  }
  const scoreArgs = { p_interview: interviewId, p_device: device };
  check(
    (await query("claim_scoring", db.rpc("claim_scoring", scoreArgs))).state ===
      "ok",
    "claim_scoring",
  );
  check(
    (await query("busy_scoring", db.rpc("claim_scoring", scoreArgs))).state ===
      "busy",
    "scoring_lock",
  );
  await query(
    "release_scoring",
    db.rpc("release_scoring", { p_interview: interviewId }),
  );
  const claimed = await query(
    "reclaim_scoring",
    db.rpc("claim_scoring", scoreArgs),
  );
  check(
    claimed.state === "ok" && claimed.answers.length === 5,
    "release_scoring_and_five_answers",
  );
  await query(
    "save_score_usage",
    db.rpc("save_score_usage", {
      p_interview: interviewId,
      p_tokens: 0,
      p_cost: 0,
    }),
  );
  const result = {
    total: 7,
    scores: { relevance: 2, clarity: 2, grammar: 1, detail: 1, confidence: 1 },
    mistakes: [],
    weakest_question: 1,
    better_answer: "Synthetic verification only.",
    next_step_roman_urdu: "Test only.",
  };
  await query(
    "finish_interview",
    db.rpc("finish_interview", {
      p_interview: interviewId,
      p_total: 7,
      p_result: result,
    }),
  );
  await query(
    "finish_interview_again",
    db.rpc("finish_interview", {
      p_interview: interviewId,
      p_total: 7,
      p_result: result,
    }),
  );
  const finished = await query(
    "read_saved_result",
    db.rpc("claim_scoring", scoreArgs),
  );
  check(
    finished.state === "finished" && finished.result.total === 7,
    "finished_result_restored",
  );
  for (const type of ["shared", "clicked_pay"])
    await query(
      "track_event",
      db.rpc("track_event", { p_device: device, p_type: type }),
    );
  const events = await query(
    "read_test_events",
    db.from("events").select("type").eq("interview_id", interviewId),
  );
  check(
    events.filter((e) => e.type === "finished").length === 1 &&
      events.some((e) => e.type === "shared") &&
      events.some((e) => e.type === "clicked_pay"),
    "event_tracking_and_idempotent_finish",
  );
  check(
    (await query("paid_daily_limit", db.rpc("start_interview", startArgs)))
      .error === "code_used_today",
    "paid_daily_limit",
  );
  check(
    (
      await query(
        "code_other_device",
        db.rpc("start_interview", { ...startArgs, p_device: otherDevice }),
      )
    ).error === "code_other_device",
    "code_device_binding",
  );
  for (const table of tables) {
    const response = await fetch(
      `${process.env.SUPABASE_URL}/rest/v1/${table}?select=*&limit=1`,
      { signal: AbortSignal.timeout(15000) },
    );
    await response.body?.cancel();
    check(
      [401, 403].includes(response.status),
      `unauthenticated_${table}_blocked`,
    );
  }
  const denied = await db.rpc("reset_code", { p_code: marker });
  check(denied.error?.code === "42501", "admin_reset_function_not_exposed");
} catch (error) {
  report.failure = {
    step:
      error instanceof AuditFailure ? error.message : "connection_or_runtime",
    code: error instanceof AuditFailure ? error.code : "details_withheld",
  };
  process.exitCode = 1;
} finally {
  if (db && seeded) {
    try {
      if (interviewId) {
        await query(
          "cleanup_events",
          db.from("events").delete().eq("interview_id", interviewId),
        );
        await query(
          "cleanup_usage",
          db.from("ai_usage").delete().eq("interview_id", interviewId),
        );
        await query(
          "cleanup_answers",
          db.from("answers").delete().eq("interview_id", interviewId),
        );
        await query(
          "cleanup_interview",
          db.from("interviews").delete().eq("id", interviewId),
        );
      }
      await query(
        "cleanup_code_events",
        db.from("events").delete().eq("code_id", codeId),
      );
      await query(
        "cleanup_code",
        db.from("access_codes").delete().eq("id", codeId),
      );
      const remaining = await query(
        "verify_cleanup",
        db.from("interviews").select("id").eq("device_id", device),
      );
      const codes = await query(
        "verify_code_cleanup",
        db.from("access_codes").select("id").eq("id", codeId),
      );
      report.cleanup = remaining.length === 0 && codes.length === 0;
    } catch {
      report.cleanup = false;
      process.exitCode = 1;
    }
  }
  if (!seeded) report.cleanup = true;
  await mkdir("artifacts/ui", { recursive: true });
  await writeFile(
    "artifacts/ui/live-database-check.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
}
