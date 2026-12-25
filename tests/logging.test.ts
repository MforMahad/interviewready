import assert from "node:assert/strict";
import { test } from "node:test";
import { AiError } from "../lib/ai.ts";
import { safeErrorDetails } from "../lib/logging.ts";

test("provider errors log status without messages, generated text, or answers", () => {
  const error = new AiError("PRIVATE_ANSWER_SENTINEL", 400);
  assert.deepEqual(safeErrorDetails(error), { type: "ai_error", status: 400 });
  assert.equal(
    JSON.stringify(safeErrorDetails(error)).includes("PRIVATE_ANSWER_SENTINEL"),
    false,
  );
});

test("unexpected errors expose no message or object fields in logs", () => {
  assert.deepEqual(safeErrorDetails(new Error("PRIVATE_DETAILS")), {
    type: "server_error",
  });
  assert.deepEqual(
    safeErrorDetails({ answer: "PRIVATE_ANSWER", secret: "PRIVATE_KEY" }),
    { type: "server_error" },
  );
});
