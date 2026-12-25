import { FRAME_MS, speechLevel } from "./clarity.ts";

/**
 * Measures volume on the stream that is already being recorded. Never open a
 * second microphone stream for this: iPhones can mute the first one.
 */
export function createMeter() {
  // Must be created inside the tap, before any await, or iPhones keep it paused.
  const context = typeof AudioContext === "undefined" ? null : new AudioContext();
  void context?.resume().catch(() => {});
  const frames: number[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;

  return {
    attach(stream: MediaStream): AnalyserNode | null {
      if (!context) return null;
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      timer = setInterval(() => {
        if (context.state !== "running") return;
        analyser.getFloatTimeDomainData(samples);
        frames.push(Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length));
      }, FRAME_MS);
      return analyser;
    },
    /** Returns the speech volume, or null if this phone couldn't measure it. */
    stop(): number | null {
      clearInterval(timer);
      void context?.close().catch(() => {});
      return frames.length >= 10 ? speechLevel(frames) : null;
    },
  };
}
