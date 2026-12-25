import { QUESTIONS } from "./questions.ts";
import type { Scorecard } from "./schema.ts";

/**
 * better_answer may only use facts the candidate said. Missing details must be
 * blanks like [your college], which are ignored here.
 */

/** Used when the model invents facts twice. One per question. */
export const SAFE_BETTER_ANSWERS = [
  "My name is [your name] and I am from [your city]. I have studied [your education]. My experience is [your experience].",
  "I studied at [your college]. These days I am [what you do now].",
  "I would rate my English [your number] out of 10, because [your reason].",
  "In the next two years, I want to [your goal]. To reach it, I am [what you are doing now].",
  "I understand you are busy, sir. May I take one minute to explain? If this is not a good time, I can call you back later.",
];
const ROLE_PLAY = 5;

const NUMBERS =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const TENS: Record<string, string> = { thirty: "30", forty: "40", fifty: "50", sixty: "60", hundred: "100", thousand: "1000" };

/** Words that claim something about the candidate's studies, work or goals. */
const CLAIMS =
  /^(schools?|colleges?|universit(y|ies)|academy|institute|courses?|certificates?|certifications?|diplomas?|degrees?|bachelors?|masters?|graduat\w*|undergraduate|intermediate|matric\w*|bcom|bsc?|bba|mba|fsc|ics|icom|computer|science|commerce|business|jobs?|shops?|stores?|compan(y|ies)|office|bank|inventory|sales\w*|cashier|receptionist|teach\w*|tutor\w*|freelanc\w*|intern\w*|managers?|supervisors?|leaders?|leadership|agents?|representatives?|fronters?|closers?|verifiers?|years?|months?|training|trained|awards?|clients?|customers?|movies?|films?|books?|podcasts?|videos?|family|father|mother|brothers?|sisters?)$/;

/** Capitalised words that aren't facts about the candidate. */
const NOT_NAMES = new Set(
  "i i'm i've i'd i'll english urdu sir madam ma'am mr mrs ms hello hi customer agent you".split(" "),
);

/** Returns the invented words, or an empty list when everything is grounded. */
export function inventedFacts(card: Scorecard, answers: string[]): string[] {
  const question = card.weakest_question;
  const rolePlay = question === ROLE_PLAY;
  const known = new Set(tokens([...answers, QUESTIONS[question - 1]].join(" ")).map((t) => stem(t.word)));
  const found = tokens(card.better_answer.replace(/\[[^\]]*\]/g, " _ ")).filter((token, i, all) => {
    const word = token.word;
    if (known.has(stem(word))) return false;
    if (/^\d/.test(toNumber(word))) {
      if (all[i - 1]?.word === "of" && all[i - 2]?.word === "out") return false;
      // "one" is mostly grammar. "30 seconds" is a polite request, not a fact.
      return word !== "one" && !(rolePlay && /^(seconds?|minutes?)$/.test(all[i + 1]?.word ?? ""));
    }
    if (token.name && !NOT_NAMES.has(word)) return true;
    return !rolePlay && CLAIMS.test(word.replace(/'s$/, ""));
  });
  return [...new Set(found.map((token) => token.word))];
}

type Token = { word: string; /** Capitalised in the middle of a sentence. */ name: boolean };

function tokens(text: string): Token[] {
  return [...text.replace(/’/g, "'").matchAll(/[\p{L}\p{M}\p{N}]+(?:'\p{L}+)?/gu)].map((match) => ({
    word: match[0].toLowerCase(),
    name: /^\p{Lu}/u.test(match[0]) && !/(^|[.!?:"“\n])\s*["“]?$/u.test(text.slice(0, match.index)),
  }));
}

function toNumber(word: string): string {
  const index = NUMBERS.indexOf(word);
  return index >= 0 ? String(index) : (TENS[word] ?? word);
}

/** "2" matches "two", and "customers" matches "customer". */
function stem(word: string): string {
  const base = toNumber(word).replace(/'s$/, "");
  return base.length > 3 ? base.replace(/ies$/, "y").replace(/s$/, "") : base;
}
