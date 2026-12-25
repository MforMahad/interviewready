import type { Interview } from "@/hooks/useInterview";
import { Button, ErrorText } from "./ui";

export function Question({ interview }: { interview: Interview }) {
  const { recorder, audioUrl, errorCode, sending, retryInSeconds } = interview;
  const recording = recorder.status === "recording";
  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">
        Sawal {interview.question} / {interview.questionCount}
      </p>
      <h1 className="text-2xl font-bold" lang="en">
        {interview.questionText}
      </h1>

      {recording ? (
        <>
          <p className="text-lg font-semibold text-red-700" role="timer">
            Recording... {recorder.secondsLeft} second baqi
          </p>
          <Button onClick={recorder.stop}>Stop</Button>
        </>
      ) : (
        <>
          {audioUrl && <audio controls playsInline className="w-full" src={audioUrl} />}
          <ErrorText code={recorder.error ?? errorCode} />
          {audioUrl && errorCode && <p>Aap ki recording is phone mein mehfooz hai.</p>}
          {audioUrl && (
            <Button
              onClick={interview.sendAnswer}
              disabled={sending || retryInSeconds > 0 || recorder.status !== "idle"}
            >
              {sending
                ? "Bhej rahe hain..."
                : retryInSeconds > 0
                  ? `Dobara koshish ${retryInSeconds} second mein`
                  : errorCode
                    ? "Dobara bhejein"
                    : "Agla"}
            </Button>
          )}
          <Button
            variant={audioUrl ? "secondary" : "primary"}
            onClick={recorder.start}
            disabled={sending || recorder.status !== "idle"}
          >
            {audioUrl ? "Dobara record karein" : `Record karein (${interview.maxSeconds} second)`}
          </Button>
        </>
      )}
    </div>
  );
}
