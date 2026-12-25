import { useBrowserCheck } from "@/hooks/useBrowserCheck";
import { OpenInBrowser } from "./OpenInBrowser";
import { PhoneIcon } from "./ui";

export function Landing({ onStart }: { onStart: () => void }) {
  const browser = useBrowserCheck();
  return (
    <section
      className="landing call-world"
      aria-label="Incoming interview call"
    >
      <p className="incoming-status">
        <span className="incoming-beacon" aria-hidden="true" />
        Interviewer is calling...
      </p>
      <h1 className="landing-headline">
        Ready for your call centre interview?
      </h1>
      <p className="landing-summary">
        Answer 5 questions. Get your score and fix your mistakes. First
        interview free.
      </p>
      {browser === null || browser === "ok" ? (
        <button
          type="button"
          className="answer-call ring-scene"
          onClick={onStart}
          disabled={browser === null}
        >
          <svg
            aria-hidden="true"
            className="dial-art"
            viewBox="0 0 400 400"
            fill="none"
          >
            <circle
              className="ring-circle"
              cx="200"
              cy="200"
              r="191"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="2 13"
            />
            <circle
              cx="200"
              cy="200"
              r="170"
              stroke="currentColor"
              strokeOpacity=".3"
            />
            <path
              d="M37 200a163 163 0 0 1 163-163M363 200a163 163 0 0 1-163 163"
              stroke="currentColor"
              strokeWidth="5"
            />
            <circle
              className="dial-face"
              cx="200"
              cy="200"
              r="139"
              fill="currentColor"
            />
            <circle
              cx="200"
              cy="200"
              r="120"
              stroke="#14213D"
              strokeOpacity=".25"
            />
            <path d="m200 52 7 12h-14l7-12Z" fill="currentColor" />
            <path d="m200 348 7-12h-14l7 12Z" fill="currentColor" />
            <circle cx="38" cy="200" r="7" fill="currentColor" />
            <circle cx="362" cy="200" r="7" fill="currentColor" />
          </svg>
          <span className="dial-handset">
            <PhoneIcon />
          </span>
          <span className="answer-label">
            {browser === null ? "Checking mic..." : "Answer call"}
          </span>
        </button>
      ) : (
        <OpenInBrowser platform={browser} />
      )}
    </section>
  );
}
