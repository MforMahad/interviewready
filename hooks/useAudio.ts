"use client";

import { useCallback, useRef, useState } from "react";

/** The current recording plus a URL to replay it. */
export function useAudio() {
  const [recording, setRecording] = useState<{ audio: Blob; url: string } | null>(null);
  const lastUrl = useRef<string | null>(null);
  const setAudio = useCallback((audio: Blob | null) => {
    if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    lastUrl.current = audio ? URL.createObjectURL(audio) : null;
    setRecording(audio && lastUrl.current ? { audio, url: lastUrl.current } : null);
  }, []);
  return { audio: recording?.audio ?? null, audioUrl: recording?.url ?? null, setAudio };
}
