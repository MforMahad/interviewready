import "server-only";
import { AiError } from "./ai.ts";

/** Never serialize provider messages: they can contain candidate answers. */
export function safeErrorDetails(error: unknown) {
  return {
    type: error instanceof AiError ? "ai_error" : "server_error",
    ...(error instanceof AiError ? { status: error.status } : {}),
  };
}
