import assert from "node:assert/strict";
import { test } from "node:test";
import { mentionsHiring, removeHiring, SAFE_TIP } from "../lib/hiring.ts";
import type { Scorecard } from "../lib/schema.ts";

const card = (change: Partial<Scorecard> = {}): Scorecard => ({
  scores: { relevance: 1, clarity: 1, grammar: 1, detail: 1, confidence: 1 },
  mistakes: [{ said: "I has", correct: "I have", why_roman_urdu: "'I' ke saath 'have' aata hai." }],
  weakest_question: 1,
  better_answer: "I have two years of experience.",
  next_step_roman_urdu: "Har sawal ka seedha jawab dein.",
  ...change,
});

test("real replies that sounded like an employer are caught", () => {
  for (const tip of [
    "Aapka interview complete ho gaya hai. Ab aapko humari HR team se agla contact milay ga.",
    "Aap ka interview complete ho gaya hai. Ab aapko humari HR team se email aayegi.",
    "Shukriya Ali. Hum aapko agle hafte tak interview ka result bata denge.",
    "Shukriya Ali, aap ki interview ke liye. Hum aap ko aglay steps ke baare mein email kar denge.",
    "Shukriya Ali. Hum aapko agle hafte tak feedback denge. Koi sawal ho to humein batayein.",
    "Hum aap ko agle stage ke baare mein jald hi inform karenge.",
    "Agar aapko shortlisting ke baad koi update milti hai, to hum aapko phone se inform karenge.",
    "Our team will contact you soon.",
    "Aap selected hain.",
  ]) {
    assert.equal(mentionsHiring(card({ next_step_roman_urdu: tip })), true, tip);
  }
});

test("genuine practice tips are left alone", () => {
  for (const tip of [
    "Har sawaal ka seedha jawab dein, aur apne tajurbe ko detail se batayein.",
    "Rozana 10 minute call centre role-play ki practice karein.",
    "Agle interview se pehle apni education ka jawab tayar karein.",
    "Roz ek jawab record karein aur usay sun kar behtar banayein.",
    "Customer ki call par pehle salam karein, phir apna naam batayein.",
    "Har jawab ko thoda sa structure dein: pehle empathy, phir value, aur phir clear next step.",
    SAFE_TIP,
  ]) {
    assert.equal(mentionsHiring(card({ next_step_roman_urdu: tip })), false, tip);
  }
});

test("a role-play answer may offer the customer a call back", () => {
  const roleplay = "I understand you are busy, sir. I will call you back tomorrow at a better time.";
  assert.equal(mentionsHiring(card({ better_answer: roleplay })), false);
  assert.equal(mentionsHiring(card({ better_answer: "Our HR team will contact you." })), true);
});

test("the last resort replaces only the bad parts and keeps the scores", () => {
  const cleaned = removeHiring(card({
    next_step_roman_urdu: "HR team aap se rabta karegi.",
    better_answer: "The HR team will decide.",
    mistakes: [card().mistakes[0], { said: "x", correct: "y", why_roman_urdu: "HR ko yeh pasand nahi." }],
  }));
  assert.equal(cleaned.next_step_roman_urdu, SAFE_TIP);
  assert.equal(cleaned.mistakes.length, 1);
  assert.equal(mentionsHiring(cleaned), false);
  assert.deepEqual(cleaned.scores, card().scores);
  assert.deepEqual(removeHiring(card()), card());
});
