import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedFacts, SAFE_BETTER_ANSWERS } from "../lib/facts.ts";
import type { Scorecard } from "../lib/schema.ts";

const said = [
  "My name is Ali. I am working since two years in a mobile shop in Lahore.",
  "I has done intermediate from Punjab College.",
  "My English is good.",
  "I want good job.",
  "Okay sir bye.",
];
const check = (better_answer: string, weakest_question = 1) =>
  inventedFacts(
    {
      scores: { relevance: 1, clarity: 1, grammar: 1, detail: 1, confidence: 1 },
      mistakes: [],
      next_step_roman_urdu: "x",
      weakest_question,
      better_answer,
    } satisfies Scorecard,
    said,
  );

test("answers built from the candidate's own facts pass", () => {
  for (const text of [
    "My name is Ali. I have worked in a mobile shop in Lahore for 2 years.",
    "I completed my intermediate at Punjab College, and I am working in a mobile shop.",
    "I would rate my English [your number] out of 10, because [your reason].",
    "I studied at [your college]. These days I am [what you do now].",
  ]) assert.deepEqual(check(text), [], text);
});

test("invented schools, courses, jobs and numbers are caught", () => {
  for (const [text, words] of [
    ["I studied at XYZ College.", ["xyz"]],
    ["I studied at Government College in Karachi.", ["government", "karachi"]],
    ["I am also taking an online course.", ["course"]],
    ["I manage inventory and handle customer queries.", ["inventory", "customer"]],
    ["I have three years of experience.", ["three"]],
    ["I rate my English 7 out of [number].", ["7"]],
    ["I want to become a team leader.", ["leader"]],
    ["I have a bachelor's degree.", ["bachelor's", "degree"]],
  ] as const) assert.deepEqual(check(text), words, text);
});

test("role-play may ask for time but not invent offers with numbers", () => {
  assert.deepEqual(check("I understand, sir. May I take 30 seconds? I can call our customers back.", 5), []);
  assert.deepEqual(check("We can save you 50 percent, sir.", 5), ["50"]);
});

test("every safe template passes its own check", () => {
  SAFE_BETTER_ANSWERS.forEach((text, i) => assert.deepEqual(check(text, i + 1), [], text));
});
