import type { Interview } from "@/hooks/useInterview";
import { MESSAGES } from "@/lib/messages";
import { Button } from "./ui";

/** Shown instead of a score. Deliberately has no offer. */
export function Unclear({ interview }: { interview: Interview }) {
  return (
    <div className="screen-card space-y-6">
      <span className="eyebrow">NO SCORE THIS TIME</span>
      <h1 className="screen-heading">We couldn&apos;t hear enough.</h1>
      <p>{MESSAGES.too_unclear}</p>
      <p>This interview was not counted, so you can take it again.</p>
      <p className="muted">
        Find a quiet place, hold the phone close and answer in English.
      </p>
      <Button onClick={interview.openDetails}>Try again</Button>
    </div>
  );
}
