import type { Interview } from "@/hooks/useInterview";
import { Button, ErrorText } from "./ui";
import { Waveform } from "./Waveform";

export function Question({ interview }: { interview: Interview }) {
  const { recorder, audioUrl, errorCode, sending, retryInSeconds } = interview;
  const recording = recorder.status === "recording";
  return (
    <div className="call-screen screen-card space-y-6">
      <div className="call-topline">
        <span className="eyebrow">PRACTICE CALL</span>
        <span className={recording ? "recording-label" : "eyebrow"}>
          {recording ? "Recording" : "Connected"}
        </span>
      </div>
      <div className="question-progress">
        {Array.from({ length: interview.questionCount }, (_, i) => (
          <span key={i} className={i < interview.question ? "filled" : ""} />
        ))}
      </div>
      <p className="eyebrow">
        Question {interview.question} of {interview.questionCount}
      </p>
      <h1 className="question-heading" lang="en">
        {interview.questionText}
      </h1>
      <p className="muted">Take your time. This is practice.</p>
      <Waveform analyser={recorder.analyser} />
      <div className="call-timer" role="timer">
        00:
        {String(
          recording ? recorder.secondsLeft : interview.maxSeconds,
        ).padStart(2, "0")}
        <span>{recording ? "SECONDS LEFT" : "SECONDS PER ANSWER"}</span>
      </div>

      {recording ? (
        <>
          <div className="recording-controls">
            <Button onClick={recorder.stop}>
              <span className="stop-square" /> Stop recording
            </Button>
          </div>
        </>
      ) : (
        <>
          {audioUrl && (
            <audio controls playsInline className="w-full" src={audioUrl} />
          )}
          <ErrorText code={recorder.error ?? errorCode} />
          {interview.canSend && errorCode && (
            <p>Your recording is safe on this phone.</p>
          )}
          {interview.canSend && (
            <Button
              onClick={interview.sendAnswer}
              disabled={
                sending || retryInSeconds > 0 || recorder.status !== "idle"
              }
            >
              {sending
                ? "Uploading..."
                : retryInSeconds > 0
                  ? `Retry in ${retryInSeconds}s`
                  : errorCode
                    ? "Retry upload"
                    : "Next question"}
            </Button>
          )}
          {interview.canRecord && (
            <Button
              variant={interview.canSend ? "secondary" : "primary"}
              onClick={recorder.start}
              disabled={sending || recorder.status !== "idle"}
            >
              {recorder.status === "starting"
                ? "Allow microphone access..."
                : audioUrl
                  ? "Record again"
                  : "Start recording"}
            </Button>
          )}
          {interview.canSkip && (
            <Button
              variant="secondary"
              onClick={interview.skipQuestion}
              disabled={sending || recorder.status !== "idle"}
            >
              Skip this question
            </Button>
          )}
        </>
      )}
    </div>
  );
}
