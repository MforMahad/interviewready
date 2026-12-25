import "server-only";
import { AiError, generateJson, type TokenUsage } from "./ai.ts";
import { inventedFacts, SAFE_BETTER_ANSWERS } from "./facts.ts";
import { mentionsHiring, removeHiring } from "./hiring.ts";
import { buildScoringInput, SCORING_PROMPT } from "./prompt.ts";
import {
  parseScorecard,
  SCORE_KEYS,
  SCORECARD_JSON_SCHEMA,
  type InterviewResult,
  type Scorecard,
} from "./schema.ts";

/**
 * Scores the whole interview. An empty answer means it was skipped as unclear:
 * it is left out completely. A bad reply is retried once.
 */
export async function scoreInterview(
  answers: string[],
  onUsage: (usage: TokenUsage) => Promise<void>,
): Promise<InterviewResult> {
  const clear = answers.filter((answer) => answer !== "").length;
  const finish = (card: Scorecard): InterviewResult => ({
    ...card,
    mistakes: onlyRealMistakes(card.mistakes, answers),
    total: addTotal(card),
    answers_scored: clear,
  });

  // Valid scores with wording we can't show: employer talk or invented facts.
  let usable: Scorecard | undefined;
  let correction = "";

  for (let attempt = 1; attempt <= 2; attempt++) {
    let json: string;
    try {
      const reply = await generateJson({
        system: SCORING_PROMPT,
        user: buildScoringInput(answers) + correction,
        name: "interview_scorecard",
        schema: SCORECARD_JSON_SCHEMA,
      });
      await onUsage(reply.usage);
      json = reply.text;
    } catch (error) {
      // Groq answers 400 when the model's own output breaks the schema.
      if (error instanceof AiError && error.status === 400 && attempt === 1) continue;
      if (usable) break;
      throw error;
    }

    const parsed = parseScorecard(json);
    const { card } = parsed;
    let problem = parsed.problem;
    if (card && !answers[card.weakest_question - 1]) problem = "weakest_question was skipped";
    else if (card) {
      const invented = inventedFacts(card, answers);
      if (mentionsHiring(card)) problem = "mentions hiring or contact";
      else if (invented.length) problem = "better_answer invents facts";
      if (problem) usable = card;
      if (invented.length) {
        correction =
          `\n\nYour last better_answer was rejected. The candidate never said: ${invented.join(", ")}. ` +
          "Use blanks in square brackets for those details.";
      }
    }
    console[problem ? "warn" : "info"](`Scorecard attempt ${attempt}: ${problem ?? "valid"}`);
    if (card && !problem) return finish(card);
  }
  if (usable) {
    const safe = removeHiring(usable);
    if (inventedFacts(safe, answers).length) {
      safe.better_answer = SAFE_BETTER_ANSWERS[safe.weakest_question - 1];
    }
    return finish(safe);
  }
  throw new AiError("Scoring returned invalid JSON twice", 502);
}

/** The total out of 10 is always ours, never the model's. */
export function addTotal(card: Pick<Scorecard, "scores">): number {
  return SCORE_KEYS.reduce((sum, key) => sum + card.scores[key], 0);
}

/**
 * Drops any "mistake" the candidate didn't actually say, and any that only
 * changes punctuation or capitals: Whisper chose those, not the speaker.
 */
export function onlyRealMistakes(mistakes: Scorecard["mistakes"], answers: string[]) {
  const spoken = answers.map(normalize);
  return mistakes.filter((m) => {
    const said = normalize(m.said);
    if (said === normalize(m.correct)) return false;
    return said !== "" && spoken.some((answer) => ` ${answer} `.includes(` ${said} `));
  });
}

function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}
