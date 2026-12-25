import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { AiError, AiRateLimitError, transcribe } from "../lib/ai.ts";

type Reply = { status: number; headers?: Record<string, string>; body: unknown };
let replies: Reply[] = [];
let requests: { url?: string; auth?: string; body: string }[] = [];

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  requests.push({ url: req.url, auth: req.headers.authorization, body });
  const reply = replies.shift()!;
  res.writeHead(reply.status, { "content-type": "application/json", ...reply.headers });
  res.end(JSON.stringify(reply.body));
});

const ok: Reply = {
  status: 200,
  body: {
    text: " Mera naam Ali hai ",
    language: "urdu",
    duration: 12,
    segments: [
      { avg_logprob: -0.2, no_speech_prob: 0, start: 0, end: 9 },
      { avg_logprob: -0.6, no_speech_prob: 0.8, start: 9, end: 12 },
    ],
  },
};
const limited = (message: string, headers: Record<string, string>): Reply => ({
  status: 429,
  headers,
  body: { error: { message, type: "rate_limit" } },
});
const go = (extra = {}) =>
  transcribe({ audio: new Blob(["sound"]), filename: "answer.mp4", ...extra });

before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  process.env.AI_BASE_URL = `http://127.0.0.1:${port}`;
  process.env.AI_API_KEY = "test-key";
  process.env.AI_TRANSCRIBE_MODEL = "whisper-large-v3";
  delete process.env.AI_TRANSCRIBE_LANGUAGE;
});
after(() => server.close());
beforeEach(() => {
  replies = [];
  requests = [];
});

test("sends the file and model, and returns a clean transcript", async () => {
  replies = [ok];
  const result = await go();
  assert.equal(result.text, "Mera naam Ali hai");
  assert.ok(Math.abs(result.avgLogprob! + 0.3) < 1e-9);
  assert.ok(Math.abs(result.noSpeechProb! - 0.2) < 1e-9, "weighted by length");
  assert.equal(requests[0].url, "/audio/transcriptions");
  assert.equal(requests[0].auth, "Bearer test-key");
  assert.match(requests[0].body, /filename="answer\.mp4"/);
  assert.match(requests[0].body, /whisper-large-v3/);
  assert.match(requests[0].body, /name="language"\r\n\r\nen\r\n/, "English by default");
});

test("the language comes from env, and blank means auto-detect", async () => {
  replies = [ok, ok];
  process.env.AI_TRANSCRIBE_LANGUAGE = "ur";
  await go();
  process.env.AI_TRANSCRIBE_LANGUAGE = "";
  await go();
  delete process.env.AI_TRANSCRIBE_LANGUAGE;
  assert.match(requests[0].body, /name="language"\r\n\r\nur\r\n/);
  assert.doesNotMatch(requests[1].body, /name="language"/);
});

test("waits for a short retry-after, then resends the same audio", async () => {
  replies = [limited("requests per minute", { "retry-after": "1" }), ok];
  const started = Date.now();
  await go();
  assert.ok(Date.now() - started >= 950);
  assert.equal(requests.length, 2);
  assert.match(requests[1].body, /sound/);
});

test("a long retry-after is handed back to the caller", async () => {
  replies = [limited("audio seconds per hour (ASH)", { "retry-after": "90.2" })];
  await assert.rejects(go(), (e) => {
    assert.ok(e instanceof AiRateLimitError);
    assert.equal(e.retryAfterSeconds, 91);
    assert.equal(e.daily, false);
    return true;
  });
  assert.equal(requests.length, 1);
});

test("a finished daily quota is flagged and never retried", async () => {
  for (const reply of [
    limited("audio seconds per day (ASD)", { "retry-after": "1" }),
    limited("limit reached", { "retry-after": "1", "x-ratelimit-remaining-requests": "0" }),
  ]) {
    replies = [reply];
    requests = [];
    await assert.rejects(go(), (e) => e instanceof AiRateLimitError && e.daily);
    assert.equal(requests.length, 1);
  }
});

test("gives up after a second 429", async () => {
  const reply = limited("requests per minute", { "retry-after": "0" });
  replies = [reply, reply];
  await assert.rejects(go(), AiRateLimitError);
  assert.equal(requests.length, 2);
});

test("other errors are not treated as rate limits", async () => {
  replies = [{ status: 401, body: { error: { message: "Invalid API Key" } } }];
  await assert.rejects(
    go(),
    (e) => e instanceof AiError && !(e instanceof AiRateLimitError) && e.status === 401,
  );
});
