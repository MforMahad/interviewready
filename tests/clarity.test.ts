import assert from "node:assert/strict";
import { test } from "node:test";
import { assessAnswer, describeVolume, looksEnglish, speechLevel } from "../lib/clarity.ts";

const good = {
  text: "I worked as a fronter and transferred leads to the closer.",
  noSpeechProb: 0.02,
  avgLogprob: -0.25,
  level: 0.08,
};
const assess = (change: object) => assessAnswer({ ...good, ...change });

test("a normal answer is clear, with or without a volume reading", () => {
  assert.equal(assess({}), "clear");
  assert.equal(assess({ level: null }), "clear");
  assert.equal(assess({ noSpeechProb: null, avgLogprob: null }), "clear");
});

test("silence, noise and unsure transcripts are unclear", () => {
  assert.equal(assess({ level: 0.001 }), "unclear");
  assert.equal(assess({ noSpeechProb: 0.8 }), "unclear");
  assert.equal(assess({ avgLogprob: -1.2 }), "unclear");
  assert.equal(assess({ noSpeechProb: 0.5, avgLogprob: -0.8 }), "unclear");
});

test("a quiet answer passes only if Whisper is confident", () => {
  assert.equal(assess({ level: 0.008 }), "clear");
  assert.equal(assess({ level: 0.008, avgLogprob: -0.7 }), "unclear");
  assert.equal(assess({ level: 0.008, noSpeechProb: 0.35 }), "unclear");
  assert.equal(assess({ avgLogprob: -0.7 }), "clear");
});

test("text Whisper invents for silence is unclear", () => {
  for (const text of ["", "you", "Thank you.", "Thank you for watching!", "Thanks for watching.", "Bye."]) {
    assert.equal(assess({ text }), "unclear", text);
  }
  assert.equal(assess({ text: "Seven out of ten." }), "clear");
});

test("clearly non-English text is rejected", () => {
  for (const text of [
    "Mera naam Ali hai aur main Lahore mein rehta hoon",
    "Main ne Punjab College se inter kiya hai aur abhi kaam nahi kar raha",
    "میرا نام علی ہے اور میں لاہور میں رہتا ہوں",
    "मेरा नाम अली है और मैं लाहौर में रहता हूँ",
    "Me llamo Ali y vivo en Lahore con mi familia desde hace muchos años",
  ]) {
    assert.equal(assess({ text }), "not_english", text);
  }
});

test("weak English, local names and a few Urdu words are accepted", () => {
  for (const text of [
    "I has done intermediate from Punjab College and I am working since two years",
    "My name is Muhammad Bilal, I live in Gulshan-e-Iqbal, Karachi",
    "Intermediate from Government College Township Lahore",
    "Fronter two years, then closer, then verifier. Dialer campaign, inbound and outbound.",
    "I want to say, matlab, I am good in English, acha, seven out of ten",
    "Okay sir no problem, main thing is it only takes one minute",
  ]) {
    assert.equal(looksEnglish(text), true, text);
  }
});

test("volume uses the loudest second, so pauses don't matter", () => {
  const pausesThenSpeech = [...Array(600).fill(0.001), ...Array(20).fill(0.1)];
  assert.ok(Math.abs(speechLevel(pausesThenSpeech) - 0.1) < 1e-9);
  assert.ok(speechLevel([...Array(600).fill(0.001), 0.05]) < 0.004, "one click is not speech");
  assert.equal(speechLevel([]), 0);
  assert.equal(describeVolume(0.001).label, "Too quiet");
  assert.equal(describeVolume(0.008).label, "Low");
  assert.equal(describeVolume(0.08).label, "Good");
  assert.ok(describeVolume(0.08).percent > describeVolume(0.008).percent);
});
