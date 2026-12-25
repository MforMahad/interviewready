import "server-only";
import { AiError, generateJson, type TokenUsage } from "./ai.ts";
import { buildScoringInput, SCORING_PROMPT } from "./prompt.ts";
import {
  parseScorecard,
  SCORE_KEYS,
  SCORECARD_JSON_SCHEMA,
  type InterviewResult,
  type Scorecard,
} from "./schema.ts";

/** Scores the whole interview. Invalid JSON is retried once. */
export async function scoreInterview(
  answers: string[],
  onUsage: (usage: TokenUsage) => Promise<void>,
): Promise<InterviewResult> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let json: string;
    try {
      const reply = await generateJson({
        system: SCORING_PROMPT,
        user: buildScoringInput(answers),
        name: "interview_scorecard",
        schema: SCORECARD_JSON_SCHEMA,
      });
      await onUsage(reply.usage);
      json = reply.text;
    } catch (error) {
      // Groq answers 400 when the model's own output breaks the schema.
      if (error instanceof AiError && error.status === 400 && attempt === 1) continue;
      throw error;
    }

    const { card, problem } = parseScorecard(json);
    console[card ? "info" : "warn"](`Scorecard attempt ${attempt}: ${problem ?? "valid"}`);
    if (card) {
      return { ...card, mistakes: onlyRealQuotes(card.mistakes, answers), total: addTotal(card) };
    }
  }
  throw new AiError("Scoring returned invalid JSON twice", 502);
}

/** The total out of 10 is always ours, never the model's. */
export function addTotal(card: Pick<Scorecard, "scores">): number {
  return SCORE_KEYS.reduce((sum, key) => sum + card.scores[key], 0);
}

/** Drops any "mistake" the candidate didn't actually say. */
export function onlyRealQuotes(mistakes: Scorecard["mistakes"], answers: string[]) {
  const spoken = answers.map(normalize);
  return mistakes.filter((m) => {
    const said = normalize(m.said);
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
