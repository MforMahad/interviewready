import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Limits } from "./limits.ts";
import type { InterviewResult } from "./schema.ts";

let client: SupabaseClient | undefined;

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY");
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(`Database ${name} failed: ${error.message}`);
  return data as T;
}

export const db = {
  startInterview: (p: {
    device: string;
    ipHash: string;
    name: string;
    code: string | null;
    limits: Limits;
  }) =>
    rpc<{ error: string } | { interviewId: string; answered: number[] }>("start_interview", {
      p_device: p.device,
      p_ip_hash: p.ipHash,
      p_name: p.name,
      p_code: p.code,
      p_limits: p.limits,
    }),

  claimAnswer: (interview: string, device: string, question: number) =>
    rpc<"ok" | "done" | "busy" | "expired" | "not_found" | "unclear_limit">("claim_answer", {
      p_interview: interview,
      p_device: device,
      p_question: question,
    }),
  releaseAnswer: (interview: string, question: number) =>
    rpc<void>("release_answer", { p_interview: interview, p_question: question }),
  saveAnswer: (
    interview: string,
    question: number,
    transcript: string,
    seconds: number,
    cost: number,
  ) =>
    rpc<void>("save_answer", {
      p_interview: interview,
      p_question: question,
      p_transcript: transcript,
      p_audio_seconds: seconds,
      p_cost: cost,
    }),

  /** Records the cost of an unusable recording and lets the user try again. */
  markUnclear: (interview: string, question: number, seconds: number, cost: number) =>
    rpc<void>("mark_unclear", {
      p_interview: interview,
      p_question: question,
      p_audio_seconds: seconds,
      p_cost: cost,
    }),
  skipAnswer: (interview: string, device: string, question: number) =>
    rpc<"ok" | "ended" | "expired" | "not_found">("skip_answer", {
      p_interview: interview,
      p_device: device,
      p_question: question,
    }),

  claimScoring: (interview: string, device: string) =>
    rpc<
      | { state: "ok"; answers: string[] }
      | { state: "finished"; result: InterviewResult | null }
      | { state: "busy" | "incomplete" | "expired" | "not_found" | "failed" | "unclear" }
    >("claim_scoring", { p_interview: interview, p_device: device }),
  releaseScoring: (interview: string) =>
    rpc<void>("release_scoring", { p_interview: interview }),
  saveScoreUsage: (interview: string, tokens: number, cost: number) =>
    rpc<void>("save_score_usage", { p_interview: interview, p_tokens: tokens, p_cost: cost }),
  finishInterview: (interview: string, result: InterviewResult) =>
    rpc<void>("finish_interview", {
      p_interview: interview,
      p_total: result.total,
      p_result: result,
    }),

  trackEvent: (device: string, type: "shared" | "clicked_pay") =>
    rpc<void>("track_event", { p_device: device, p_type: type }),
};
