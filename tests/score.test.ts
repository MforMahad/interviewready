import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { SAFE_BETTER_ANSWERS } from "../lib/facts.ts";
import { SAFE_TIP } from "../lib/hiring.ts";
import { buildScoringInput, SCORING_PROMPT } from "../lib/prompt.ts";
import { QUESTIONS } from "../lib/questions.ts";
import { parseScorecard, SCORECARD_JSON_SCHEMA } from "../lib/schema.ts";
import { onlyRealMistakes, scoreInterview } from "../lib/score.ts";
import { readFile } from "node:fs/promises";

const card = () => ({
  scores: { relevance: 2, clarity: 1, grammar: 1, detail: 0, confidence: 2 },
  mistakes: [
    { said: "I am working since two years", correct: "I have been working for two years", why_roman_urdu: "Wajah" },
    { said: "I never said this", correct: "x", why_roman_urdu: "Wajah" },
  ],
  weakest_question: 3,
  better_answer: "I am good at English because [your reason].",
  next_step_roman_urdu: "Rozana practice karein.",
});
const answers = ["Hello. I am working, since two years!", "two", "three", "four", "five"];

let replies: { status: number; content: string }[] = [];
let bodies: { response_format: unknown }[] = [];
const server = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  bodies.push(JSON.parse(body));
  const { status, content } = replies.shift()!;
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(status === 200
    ? { choices: [{ message: { content } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }
    : { error: { message: content } }));
});
before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.AI_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  process.env.AI_API_KEY = "k";
  process.env.AI_SCORE_MODEL = "openai/gpt-oss-120b";
});
after(() => server.close());
beforeEach(() => { replies = []; bodies = []; });
const reply = (change = {}) => ({ status: 200, content: JSON.stringify({ ...card(), ...change }) });
const good = () => reply();
const HR_TIP = "Hamari HR team aap se rabta karegi.";
const noUsage = async () => {};

test("code adds the total and drops quotes the candidate never said", async () => {
  replies = [good()];
  const result = await scoreInterview(answers, async () => {});
  assert.equal(result.total, 6);
  assert.deepEqual(result.mistakes.map((m) => m.said), ["I am working since two years"]);
  assert.equal(bodies.length, 1);
  assert.deepEqual(bodies[0].response_format, {
    type: "json_schema",
    json_schema: { name: "interview_scorecard", strict: true, schema: SCORECARD_JSON_SCHEMA },
  });
});

test("corrections that only change punctuation or capitals are dropped", () => {
  const why_roman_urdu = "Comma lagayein.";
  const spoken = ["I am a verifier and QA checks my calls."];
  assert.deepEqual(onlyRealMistakes([
    { said: "I am a verifier and QA checks my calls.", correct: "I am a verifier, and QA checks my calls.", why_roman_urdu },
    { said: "i am a verifier", correct: "I am a verifier", why_roman_urdu },
  ], spoken), []);
});

test("invalid JSON is retried exactly once, and both calls are counted", async () => {
  let calls = 0;
  const count = async () => { calls++; };
  replies = [{ status: 200, content: "{oops" }, good()];
  assert.equal((await scoreInterview(answers, count)).total, 6);
  assert.equal(calls, 2);
  replies = [{ status: 200, content: "{}" }, { status: 200, content: "" }];
  await assert.rejects(scoreInterview(answers, count), /invalid JSON twice/);
  assert.equal(calls, 4);
});

test("a 400 for bad model output is retried once; other errors are not", async () => {
  const bad = { status: 400, content: "Generated JSON does not match the expected schema" };
  replies = [bad, good()];
  assert.equal((await scoreInterview(answers, async () => {})).total, 6);
  replies = [bad, bad];
  await assert.rejects(scoreInterview(answers, async () => {}));
  bodies = [];
  replies = [{ status: 500, content: "down" }];
  await assert.rejects(scoreInterview(answers, async () => {}));
  assert.equal(bodies.length, 1);
});

test("parseScorecard rejects wrong shapes and keeps at most 3 mistakes", () => {
  const parse = (change: object) => parseScorecard(JSON.stringify({ ...card(), ...change }));
  assert.equal(parse({}).problem, undefined);
  assert.match(parseScorecard("{oops").problem!, /not JSON/);
  assert.equal(parse({ scores: { ...card().scores, grammar: 3 } }).problem, "scores.grammar");
  assert.equal(parse({ scores: { relevance: 2 } }).problem, "scores.clarity");
  assert.equal(parse({ weakest_question: 6 }).problem, "weakest_question");
  assert.equal(parse({ better_answer: "" }).problem, "better_answer");
  assert.equal(parse({ mistakes: [{ said: "x" }] }).problem, "mistakes item");
  assert.deepEqual(parse({ mistakes: [] }).card?.mistakes, []);
  const blank = { ...card().mistakes[0], correct: "" };
  assert.equal(parse({ mistakes: [blank, card().mistakes[0]] }).card?.mistakes.length, 1);
  assert.equal(parse({ mistakes: Array(5).fill(card().mistakes[0]) }).card?.mistakes.length, 3);
});

test("a result that sounds like an employer is retried, and a clean retry wins", async () => {
  replies = [reply({ next_step_roman_urdu: HR_TIP }), good()];
  const result = await scoreInterview(answers, noUsage);
  assert.equal(result.next_step_roman_urdu, card().next_step_roman_urdu);
  assert.equal(bodies.length, 2);
});

test("two such results keep the scores but get the safe tip", async () => {
  for (const second of [reply({ next_step_roman_urdu: HR_TIP }), { status: 200, content: "{oops" }, { status: 500, content: "down" }]) {
    replies = [reply({ next_step_roman_urdu: HR_TIP }), second];
    bodies = [];
    const result = await scoreInterview(answers, noUsage);
    assert.equal(result.next_step_roman_urdu, SAFE_TIP);
    assert.equal(result.total, 6);
    assert.equal(bodies.length, 2);
  }
});

test("invented facts are retried with a correction, then replaced by blanks", async () => {
  const invented = { better_answer: "I rate it 8 because I did a course at Punjab College." };
  replies = [reply(invented), good()];
  assert.equal((await scoreInterview(answers, noUsage)).better_answer, card().better_answer);
  const retry = JSON.stringify(bodies[1]);
  assert.match(retry, /never said: 8, course, punjab, college/);
  replies = [reply(invented), reply(invented)];
  const result = await scoreInterview(answers, noUsage);
  assert.equal(result.better_answer, SAFE_BETTER_ANSWERS[2]);
  assert.equal(result.total, 6);
});

test("a skipped question is never sent, and can't be the weakest", async () => {
  const skipped = [answers[0], "two", "", "four", "five"];
  const sent = JSON.parse(buildScoringInput(skipped)) as { number: number }[];
  assert.deepEqual(sent.map((q) => q.number), [1, 2, 4, 5]);
  replies = [reply({ weakest_question: 3 }), reply({ weakest_question: 4 })];
  const result = await scoreInterview(skipped, noUsage);
  assert.equal(result.weakest_question, 4);
  assert.equal(result.answers_scored, 4);
});

test("the questions and every prompt rule match brief.md", async () => {
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const brief = flat(await readFile(new URL("../brief.md", import.meta.url), "utf8"));
  const [rules, format] = SCORING_PROMPT.split("JSON FORMAT");
  assert.ok(brief.includes(flat(format)));
  // Our own additions. This one is needed because a skipped question is left out.
  const extra = "- If a question number is missing from the input, its recording failed. Ignore that question completely.";
  assert.ok(flat(rules).includes(extra));
  const english = "- Write better_answer in simple English, exactly as they could say it.";
  assert.ok(flat(rules).includes(english));
  const items = flat(rules).replace(extra, "").replace(english, "").split(/ (?=- )| (?=0 = missing)| (?=Rules:)/).map(flat).filter(Boolean);
  assert.ok(items.length >= 20);
  for (const item of items) assert.ok(brief.includes(item), item);
  for (const term of ["fronter", "closer", "verifier", "One good answer must earn some credit", "ONE practice tip"]) {
    assert.ok(SCORING_PROMPT.includes(term), term);
  }
  QUESTIONS.forEach((q, i) => assert.ok(brief.includes(`${i + 1}. ${flat(q)}`), q));
});
