import type { Interview } from "@/hooks/useInterview";
import { QUESTIONS } from "@/lib/questions";
import { SCORE_KEYS } from "@/lib/schema";
import { Offer } from "./Offer";
import { Button, primary } from "./ui";

export function Result({ interview }: { interview: Interview }) {
  const { result } = interview;
  if (!result) return null;
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-xl font-bold">{interview.name}, aap ka score</h1>
        <p className="text-5xl font-bold">{result.total}/10</p>
        <ul>
          {SCORE_KEYS.map((key) => (
            <li key={key} className="flex justify-between border-b border-gray-200 py-2">
              <span className="capitalize">{key}</span>
              <span>{result.scores[key]}/2</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Ghaltiyan</h2>
        {result.mistakes.length === 0 && <p>Koi bari ghalti nahi mili. Bohat achay!</p>}
        {result.mistakes.map((mistake, i) => (
          <div key={i} className="space-y-1 rounded-lg border border-gray-300 p-3">
            <p>
              <strong>Aap ne kaha:</strong> {mistake.said}
            </p>
            <p>
              <strong>Sahi:</strong> {mistake.correct}
            </p>
            <p>{mistake.why_roman_urdu}</p>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-bold">Behtar jawab</h2>
        <p className="text-sm text-gray-600">
          Sawal {result.weakest_question}: {QUESTIONS[result.weakest_question - 1]}
        </p>
        <p>{result.better_answer}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-bold">Agla qadam</h2>
        <p>{result.next_step_roman_urdu}</p>
      </section>

      <a
        className={primary}
        href={interview.getShareUrl()}
        target="_blank"
        rel="noopener"
        onClick={interview.trackShare}
      >
        WhatsApp par share karein
      </a>
      <Offer interview={interview} />
      <Button variant="secondary" onClick={interview.openDetails}>
        Access code se naya interview
      </Button>
    </div>
  );
}
