import type { Interview } from "@/hooks/useInterview";
import { Button, ErrorText } from "./ui";

export function Scoring({ interview }: { interview: Interview }) {
  const { errorCode, retryInSeconds, sending } = interview;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">
        {errorCode ? "Result abhi nahi ban saka" : "Aap ka result ban raha hai..."}
      </h1>
      <ErrorText code={errorCode} />
      {errorCode && (
        <Button onClick={interview.retryScoring} disabled={sending || retryInSeconds > 0}>
          {retryInSeconds > 0 ? `Dobara koshish ${retryInSeconds} second mein` : "Dobara koshish karein"}
        </Button>
      )}
    </div>
  );
}
