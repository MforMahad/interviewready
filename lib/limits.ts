import "server-only";
import { MAX_SECONDS, QUESTIONS } from "./questions.ts";

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a positive number`);
  return value;
}

/** USD cost of an AI call, from prices in env. */
export function audioCost(seconds: number): number {
  const billed = Math.max(seconds, 10); // Groq bills at least 10 seconds.
  return (billed / 3600) * num("AI_PRICE_AUDIO_HOUR", 0.111);
}
export function tokenCost(input: number, output: number): number {
  return (
    (input * num("AI_PRICE_INPUT_MTOK", 0.33) + output * num("AI_PRICE_OUTPUT_MTOK", 0.71)) / 1e6
  );
}

/** Everything start_interview() needs. Defaults match this Groq account. */
export function getLimits() {
  const scoreTokens = num("RESERVE_SCORE_TOKENS", 8000);
  const audioSeconds = QUESTIONS.length * MAX_SECONDS;
  return {
    ipPerDay: num("LIMIT_IP_PER_DAY", 30),
    holdMinutes: 60,
    paidReserve: num("PAID_RESERVE", 0.4),
    capUsd: { free: num("CAP_FREE_USD", 3), paid: num("CAP_PAID_USD", 2) },
    day: {
      transcribeRequests: num("QUOTA_TRANSCRIBE_REQUESTS_DAY", 100),
      audioSeconds: num("QUOTA_AUDIO_SECONDS_DAY", 7200),
      scoreRequests: num("QUOTA_SCORE_REQUESTS_DAY", 100),
      scoreTokens: num("QUOTA_SCORE_TOKENS_DAY", 200_000),
    },
    hourAudioSeconds: num("QUOTA_AUDIO_SECONDS_HOUR", 1800),
    // One full interview, including the single scoring retry.
    need: {
      transcribeRequests: QUESTIONS.length,
      audioSeconds,
      scoreRequests: 2,
      scoreTokens,
      costUsd: audioCost(audioSeconds) + tokenCost(scoreTokens / 2, scoreTokens / 2),
    },
  };
}
export type Limits = ReturnType<typeof getLimits>;
