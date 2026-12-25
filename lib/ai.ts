import "server-only";

// All AI provider code lives here. Groq's API is OpenAI-compatible, so
// switching provider should mostly mean changing the AI_* env variables.
// Docs: https://console.groq.com/docs/speech-to-text
//       https://console.groq.com/docs/rate-limits

const DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const REQUEST_TIMEOUT_MS = 30_000;

export class AiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AiError";
    this.status = status;
  }
}

/**
 * Thrown on a 429 we should not wait out inside the request.
 * daily = true  -> show "try again tomorrow"
 * daily = false -> keep the recording and retry after retryAfterSeconds
 */
export class AiRateLimitError extends AiError {
  readonly retryAfterSeconds: number;
  readonly daily: boolean;
  constructor(message: string, retryAfterSeconds: number, daily: boolean) {
    super(message, 429);
    this.name = "AiRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
    this.daily = daily;
  }
}

export type Transcript = {
  text: string;
  model: string;
  language: string | null;
  durationSeconds: number | null;
  /** Closer to 0 is more confident. Null if the provider omits it. */
  avgLogprob: number | null;
  /** Near 1 suggests silence or noise. Null if the provider omits it. */
  noSpeechProb: number | null;
};

export async function transcribe(input: {
  audio: Blob;
  /** The extension must match the real format, e.g. answer.webm or answer.mp4. */
  filename: string;
  model?: string;
  /** ISO-639-1 code such as "en" or "ur". Empty string means auto-detect. */
  language?: string;
  /** Longest 429 wait to absorb here; longer waits throw AiRateLimitError. */
  maxWaitSeconds?: number;
}): Promise<Transcript> {
  const model = input.model ?? requireEnv("AI_TRANSCRIBE_MODEL");
  const language = input.language ?? process.env.AI_TRANSCRIBE_LANGUAGE ?? "en";

  const form = new FormData();
  form.append("file", input.audio, input.filename);
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (language) form.append("language", language);

  const response = await post(
    "/audio/transcriptions",
    form,
    input.maxWaitSeconds ?? 5,
  );
  const data = (await response.json()) as {
    text?: unknown;
    language?: string;
    duration?: number;
    segments?: Segment[];
  };
  if (typeof data.text !== "string") {
    throw new AiError("Transcription response had no text", 502);
  }

  const segments = data.segments ?? [];
  return {
    text: data.text.trim(),
    model,
    language: data.language ?? null,
    durationSeconds: data.duration ?? null,
    avgLogprob: average(segments, (s) => s.avg_logprob),
    noSpeechProb: average(segments, (s) => s.no_speech_prob),
  };
}

type Segment = {
  avg_logprob: number;
  no_speech_prob: number;
  start?: number;
  end?: number;
};

/** Weighted by length, so one short pause can't condemn a good answer. */
function average(segments: Segment[], value: (s: Segment) => number): number | null {
  if (!segments.length) return null;
  const weight = (s: Segment) => Math.max((s.end ?? 1) - (s.start ?? 0), 0.1);
  const total = segments.reduce((sum, s) => sum + weight(s), 0);
  return segments.reduce((sum, s) => sum + value(s) * weight(s), 0) / total;
}

export type TokenUsage = { inputTokens: number; outputTokens: number };

/** Asks the scoring model for JSON that follows a schema (strict mode). */
export async function generateJson(input: {
  system: string;
  user: string;
  name: string;
  schema: object;
  maxWaitSeconds?: number;
}): Promise<{ text: string; usage: TokenUsage }> {
  const effort = process.env.AI_SCORE_REASONING_EFFORT;
  const response = await post(
    "/chat/completions",
    JSON.stringify({
      model: requireEnv("AI_SCORE_MODEL"),
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
      temperature: 0.2,
      max_completion_tokens: 3000,
      ...(effort ? { reasoning_effort: effort } : {}),
      response_format: {
        type: "json_schema",
        json_schema: { name: input.name, strict: true, schema: input.schema },
      },
    }),
    input.maxWaitSeconds ?? 5,
  );
  const data = (await response.json()) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    // Cut-off or missing output is simply invalid JSON to the caller.
    text: data.choices?.[0]?.message?.content ?? "",
    usage: {
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    },
  };
}

/** Sends a request, waiting once if the provider asks for a short pause. */
async function post(
  path: string,
  body: FormData | string,
  maxWaitSeconds: number,
): Promise<Response> {
  const baseUrl = process.env.AI_BASE_URL || DEFAULT_BASE_URL;
  const apiKey = requireEnv("AI_API_KEY");

  for (let attempt = 0; ; attempt++) {
    const response = await fetch(baseUrl + path, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) return response;

    const message = await readErrorMessage(response);
    if (response.status !== 429) throw new AiError(message, response.status);

    const retryAfter = parseRetryAfter(response.headers.get("retry-after"));
    const daily = isDailyLimit(message, response.headers);
    if (daily || attempt > 0 || retryAfter > maxWaitSeconds) {
      throw new AiRateLimitError(message, retryAfter, daily);
    }
    await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
  }
}

function isDailyLimit(message: string, headers: Headers): boolean {
  // Groq documents this header as always referring to requests per DAY.
  if (headers.get("x-ratelimit-remaining-requests") === "0") return true;
  // Daily token and audio limits have no header, only the error text.
  return /per day|\b(RPD|TPD|ASD)\b/i.test(message);
}

function parseRetryAfter(value: string | null): number {
  const seconds = Number(value);
  return value && Number.isFinite(seconds) && seconds >= 0
    ? Math.ceil(seconds)
    : 60;
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text();
  try {
    return JSON.parse(text).error.message ?? text;
  } catch {
    return text.slice(0, 300) || `HTTP ${response.status}`;
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
