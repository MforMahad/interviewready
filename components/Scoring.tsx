import type { Interview } from "@/hooks/useInterview";
import { Button, ErrorText, PhoneIcon } from "./ui";

export function Scoring({ interview }: { interview: Interview }) {
  const { errorCode, retryInSeconds, sending } = interview;
  return (
    <div
      className="screen-card processing-screen space-y-6"
      aria-live="polite"
      aria-busy={!errorCode}
    >
      <span className="eyebrow">CALL ENDED</span>
      <div className="ended-symbol">
        <PhoneIcon ended />
      </div>
      <h1 className="screen-heading">
        {errorCode
          ? "Your result is not ready."
          : "Call ended. Your result is on its way."}
      </h1>
      {!errorCode && (
        <>
          <p className="muted">We are reviewing your five answers.</p>
          <div
            className="processing-track"
            role="progressbar"
            aria-label="Preparing your result"
          >
            <span />
          </div>
          <p className="eyebrow">PLEASE WAIT...</p>
        </>
      )}
      <ErrorText code={errorCode} />
      {errorCode && (
        <Button
          onClick={interview.retryScoring}
          disabled={sending || retryInSeconds > 0}
        >
          {retryInSeconds > 0 ? `Retry in ${retryInSeconds}s` : "Try again"}
        </Button>
      )}
    </div>
  );
}
