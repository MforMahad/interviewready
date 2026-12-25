import type { Interview } from "@/hooks/useInterview";
import { MIC_CHECK_SECONDS, useMicCheck } from "@/hooks/useMicCheck";
import { MESSAGES } from "@/lib/messages";
import { Button, ErrorText } from "./ui";
import { Waveform } from "./Waveform";

export function MicCheck({ interview }: { interview: Interview }) {
  const check = useMicCheck();
  const { recorder, audioUrl, volume } = check;
  const recording = recorder.status === "recording";
  return (
    <div className="call-screen screen-card space-y-6">
      <span className="eyebrow">MIC CHECK</span>
      <h1 className="question-heading">
        {audioUrl && !check.tooQuiet
          ? "Can you hear yourself clearly?"
          : "Let's check your microphone."}
      </h1>
      <p className="muted">
        {audioUrl
          ? "Listen to your recording. Turn your phone volume up."
          : `Say your name and city. We record for ${MIC_CHECK_SECONDS} seconds. This test is not uploaded.`}
      </p>
      <Waveform analyser={recorder.analyser} />
      {recording && (
        <p className="recording-label" role="timer">
          Speak now... {recorder.secondsLeft}
        </p>
      )}

      {audioUrl && !recording && (
        <>
          <audio autoPlay controls playsInline className="w-full" src={audioUrl} />
          {volume && (
            <div className="volume-check">
              <span>Volume: {volume.label}</span>
              <div
                className="volume-bar"
                role="meter"
                aria-label="Microphone volume"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={volume.percent}
                aria-valuetext={volume.label}
              >
                <i style={{ width: `${volume.percent}%` }} />
              </div>
            </div>
          )}
        </>
      )}
      <ErrorText code={recorder.error ?? interview.errorCode} />
      {audioUrl && check.tooQuiet && (
        <p role="alert" className="error-panel">
          {MESSAGES.unclear}
        </p>
      )}
      {(check.saidNo || (audioUrl && check.tooQuiet)) && (
        <ul className="list-disc space-y-1 pl-5">
          <li>Hold the phone close to your mouth.</li>
          <li>Disconnect Bluetooth earphones.</li>
          <li>Move to a quiet place and speak louder.</li>
        </ul>
      )}

      {audioUrl && !recording && !check.tooQuiet && (
        <Button onClick={interview.confirmMic} disabled={interview.sending}>
          Yes, start question 1
        </Button>
      )}
      {audioUrl && !recording && !check.tooQuiet ? (
        <Button variant="secondary" onClick={check.sayNo}>
          No, check again
        </Button>
      ) : (
        !recording && (
          <Button onClick={check.record} disabled={recorder.status !== "idle"}>
            {recorder.status === "starting"
              ? "Allow microphone access..."
              : audioUrl || check.saidNo
                ? "Test again"
                : "Test my microphone"}
          </Button>
        )
      )}
    </div>
  );
}
