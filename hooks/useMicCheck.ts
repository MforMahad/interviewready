"use client";

import { useCallback, useState } from "react";
import { describeVolume, SILENT_LEVEL } from "@/lib/clarity";
import { useAudio } from "./useAudio";
import { useRecorder } from "./useRecorder";

export const MIC_CHECK_SECONDS = 3;

/** A 3-second test recording. It stays on the phone and is never uploaded. */
export function useMicCheck() {
  const { audioUrl, setAudio } = useAudio();
  const [level, setLevel] = useState<number | null>(null);
  const [saidNo, setSaidNo] = useState(false);
  const recorder = useRecorder(
    MIC_CHECK_SECONDS,
    useCallback(
      (audio: Blob, measured: number | null) => {
        setAudio(audio);
        setLevel(measured);
      },
      [setAudio],
    ),
  );
  return {
    recorder,
    audioUrl,
    volume: level === null ? null : describeVolume(level),
    tooQuiet: level !== null && level < SILENT_LEVEL,
    saidNo,
    record: () => {
      setAudio(null);
      setSaidNo(false);
      void recorder.start();
    },
    sayNo: () => {
      setAudio(null);
      setSaidNo(true);
    },
  };
}
