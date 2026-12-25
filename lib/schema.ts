export const SCORE_KEYS = ["relevance", "clarity", "grammar", "detail", "confidence"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];

export type Scorecard = {
  scores: Record<ScoreKey, 0 | 1 | 2>;
  mistakes: { said: string; correct: string; why_roman_urdu: string }[];
  weakest_question: number;
  better_answer: string;
  next_step_roman_urdu: string;
};

/** What the result page receives: the model's scorecard plus our own total. */
export type InterviewResult = Scorecard & { total: number; answers_scored: number };

const text = { type: "string" };
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/** Strict mode needs every field required and no additional properties. */
export const SCORECARD_JSON_SCHEMA = object({
  scores: object(
    Object.fromEntries(SCORE_KEYS.map((key) => [key, { type: "integer", enum: [0, 1, 2] }])),
  ),
  mistakes: {
    type: "array",
    items: object({ said: text, correct: text, why_roman_urdu: text }),
  },
  weakest_question: { type: "integer", enum: [1, 2, 3, 4, 5] },
  better_answer: text,
  next_step_roman_urdu: text,
});

type Parsed = { card: Scorecard; problem?: undefined } | { card?: undefined; problem: string };

/** `problem` names the bad field, never its content, so it is safe to log. */
export function parseScorecard(json: string): Parsed {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { problem: `not JSON (${json.length} characters)` };
  }
  if (!isRecord(data)) return { problem: "not an object" };
  if (!isRecord(data.scores)) return { problem: "scores" };
  if (!Array.isArray(data.mistakes)) return { problem: "mistakes" };

  const { scores, mistakes, weakest_question, better_answer, next_step_roman_urdu } = data;
  const badScore = SCORE_KEYS.find((key) => ![0, 1, 2].includes(scores[key] as number));
  if (badScore) return { problem: `scores.${badScore}` };
  if (![1, 2, 3, 4, 5].includes(weakest_question as number)) return { problem: "weakest_question" };
  if (!isText(better_answer)) return { problem: "better_answer" };
  if (!isText(next_step_roman_urdu)) return { problem: "next_step_roman_urdu" };
  const fields = ["said", "correct", "why_roman_urdu"];
  if (!mistakes.every((m) => isRecord(m) && fields.every((f) => typeof m[f] === "string"))) {
    return { problem: "mistakes item" };
  }

  const card: Scorecard = {
    scores: Object.fromEntries(SCORE_KEYS.map((key) => [key, scores[key]])) as Scorecard["scores"],
    // The model sometimes leaves "correct" blank; that item helps nobody.
    mistakes: (mistakes as Scorecard["mistakes"])
      .filter((m) => isText(m.said) && isText(m.correct) && isText(m.why_roman_urdu))
      .slice(0, 3)
      .map(({ said, correct, why_roman_urdu }) => ({ said, correct, why_roman_urdu })),
    weakest_question: weakest_question as number,
    better_answer,
    next_step_roman_urdu,
  };
  return { card };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
