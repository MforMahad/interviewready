import { ScoreReveal } from "./ScoreReveal";
import { ShareCard } from "./ShareCard";
import type { Interview } from "@/hooks/useInterview";
import { QUESTIONS } from "@/lib/questions";
import { SCORE_KEYS } from "@/lib/schema";
import { Offer } from "./Offer";
import { Button, primary } from "./ui";

export function Result({ interview }: { interview: Interview }) {
  const { result } = interview;
  if (!result) return null;
  return (
    <div className="result-screen space-y-8">
      <section className="report-card space-y-3">
        <div className="call-topline">
          <span className="eyebrow">YOUR CALL REPORT</span>
          <span className="eyebrow">{result.answers_scored ?? 5} ANSWERS SCORED</span>
        </div>
        <h1 className="screen-heading">
          {interview.name},<br />
          here is your score.
        </h1>
        <ScoreReveal score={result.total} />
        <ul className="skill-list">
          {SCORE_KEYS.map((key) => (
            <li
              key={key}
              className="flex justify-between border-b border-gray-200 py-2"
            >
              <span className="capitalize">{key}</span>
              <span className="skill-score">
                <i style={{ width: `${result.scores[key] * 50}%` }} />
                <b>{result.scores[key]}/2</b>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="feedback-section space-y-3">
        <span className="eyebrow">YOUR FEEDBACK</span>
        <h2 className="text-xl font-bold">What to improve</h2>
        {result.mistakes.length === 0 && (
          <p>No major mistakes found. Well done!</p>
        )}
        {result.mistakes.map((mistake, i) => (
          <div key={i} className="mistake-card space-y-1">
            <p>
              <strong>You said:</strong> {mistake.said}
            </p>
            <p>
              <strong>Better answer:</strong> {mistake.correct}
            </p>
            <p lang="ur-Latn">{mistake.why_roman_urdu}</p>
          </div>
        ))}
      </section>

      <section className="feedback-section space-y-2">
        <h2 className="text-xl font-bold">A better answer</h2>
        <p className="text-sm text-gray-600">
          Question {result.weakest_question}:{" "}
          {QUESTIONS[result.weakest_question - 1]}
        </p>
        <p>{result.better_answer}</p>
      </section>

      <section className="feedback-section space-y-2">
        <h2 className="text-xl font-bold">Your next step</h2>
        <p lang="ur-Latn">{result.next_step_roman_urdu}</p>
      </section>

      <ShareCard
        name={interview.name}
        score={result.total}
        onShare={interview.trackShare}
      />
      <a
        className={primary}
        href={interview.getShareUrl()}
        target="_blank"
        rel="noopener"
        onClick={interview.trackShare}
      >
        Share on WhatsApp
      </a>
      <Offer interview={interview} />
      <Button variant="secondary" onClick={interview.openDetails}>
        Start with an access code
      </Button>
    </div>
  );
}
