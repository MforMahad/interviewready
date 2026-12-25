import { isErrorCode, type ErrorCode } from "./messages.ts";
import type { InterviewResult } from "./schema.ts";

/** Browser-side calls to our own API. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly retryAfterSeconds: number;
  constructor(code: ErrorCode, retryAfterSeconds = 0) {
    super(code);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function post<T>(path: string, body: FormData | object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(
      path,
      body instanceof FormData
        ? { method: "POST", body }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw new ApiError("network");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      isErrorCode(data?.error) ? data.error : "server_error",
      data?.retryAfterSeconds,
    );
  }
  if (!data) throw new ApiError("network");
  return data as T;
}

export const api = {
  start: (input: { name: string; code: string; consent: boolean }) =>
    post<{ interviewId: string; answered: number[] }>("/api/start", input),

  answer: (interviewId: string, question: number, audio: Blob, level: number | null) => {
    const form = new FormData();
    form.append("interviewId", interviewId);
    form.append("question", String(question));
    form.append("audio", audio, "answer");
    if (level !== null) form.append("level", String(level));
    return post<{ ok: true }>("/api/answer", form);
  },

  /** Leaves out a question we couldn't hear. */
  skip: (interviewId: string, question: number) => {
    const form = new FormData();
    form.append("interviewId", interviewId);
    form.append("question", String(question));
    form.append("skip", "1");
    return post<{ ok: true }>("/api/answer", form);
  },

  finish: (interviewId: string) => post<InterviewResult>("/api/finish", { interviewId }),

  /** keepalive lets it finish while WhatsApp opens. Never blocks the user. */
  track: (type: "shared" | "clicked_pay") => {
    void fetch("/api/track", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    }).catch(() => {});
  },
};
