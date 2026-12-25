"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickMimeType } from "@/lib/browser";
import type { ErrorCode } from "@/lib/messages";

const MIN_MS = 1000;

/** Microphone only: start, stop, timer. Hands the finished audio to onRecorded. */
export function useRecorder(maxSeconds: number, onRecorded: (audio: Blob) => void) {
  const [status, setStatus] = useState<"idle" | "starting" | "recording">("idle");
  const [secondsLeft, setSecondsLeft] = useState(maxSeconds);
  const [error, setError] = useState<ErrorCode | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const starting = useRef(false);
  const unmounted = useRef(false);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      stop();
    };
  }, [stop]);

  const start = useCallback(async () => {
    if (starting.current || recorder.current) return;
    starting.current = true;
    setError(null);
    setStatus("starting");

    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (unmounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mic = stream;
      const media = new MediaRecorder(mic, {
        mimeType: pickMimeType(navigator.userAgent, (t) => MediaRecorder.isTypeSupported(t)),
        audioBitsPerSecond: 32_000,
      });
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const left = maxSeconds - (Date.now() - startedAt) / 1000;
        setSecondsLeft(Math.max(0, Math.ceil(left)));
        if (left <= 0) stop();
      }, 200);

      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      // Also fires if a phone call or another app takes the mic away.
      media.onstop = () => {
        clearInterval(timer);
        mic.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        if (unmounted.current) return;
        setStatus("idle");
        const audio = new Blob(chunks, { type: media.mimeType || chunks[0]?.type });
        if (audio.size === 0 || Date.now() - startedAt < MIN_MS) setError("too_short");
        else onRecorded(audio);
      };

      recorder.current = media;
      media.start();
      setSecondsLeft(maxSeconds);
      setStatus("recording");
    } catch (cause) {
      stream?.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setStatus("idle");
      const denied = cause instanceof DOMException && cause.name === "NotAllowedError";
      setError(denied ? "mic_denied" : "mic_failed");
    } finally {
      starting.current = false;
    }
  }, [maxSeconds, onRecorded, stop]);

  return { status, secondsLeft, error, start, stop };
}
