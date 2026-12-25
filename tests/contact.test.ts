import assert from "node:assert/strict";
import { test } from "node:test";
import { payLink } from "../lib/contact.ts";

test("email offer keeps its exact subject and body, including plus addresses", () => {
  const link = new URL(payLink(" contact+passes@example.test ")!);
  assert.equal(link.protocol, "mailto:");
  assert.equal(
    decodeURIComponent(link.pathname),
    "contact+passes@example.test",
  );
  assert.equal(link.searchParams.get("subject"), "InterviewReady 30-day pass");
  assert.equal(
    link.searchParams.get("body"),
    "Hi, I want the 30-day pass for Rs 399. Please send me the payment details.",
  );
});

test("email offer is unavailable for blank addresses or header injection", () => {
  assert.equal(payLink("  "), null);
  assert.equal(
    payLink("contact@example.test\r\nBcc: other@example.test"),
    null,
  );
});
