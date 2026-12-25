import { useEffect, useRef } from "react";
/** Draws the recorder's own audio. It must never open the microphone itself. */
export function Waveform({ analyser }: { analyser: AnalyserNode | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = analyser !== null;
  useEffect(() => {
    if (!analyser) return;
    let frame = 0;
    let previous = 0;
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Speech sits in roughly the lowest third of the spectrum.
    const bins = Math.floor(samples.length / 3 / 40);
    function draw(time: number) {
      frame = requestAnimationFrame(draw);
      if (time - previous < (reduced ? 220 : 50)) return;
      previous = time;
      const brush = canvas.current?.getContext("2d");
      if (!analyser || !brush) return;
      analyser.getByteFrequencyData(samples);
      brush.clearRect(0, 0, 640, 160);
      brush.fillStyle = "#E5383B";
      for (let i = 0; i < 40; i++) {
        const loudest = Math.max(...samples.subarray(i * bins, (i + 1) * bins));
        const height = Math.max(6, (loudest / 255) * 140);
        brush.beginPath();
        brush.roundRect(i * 16 + 3, (160 - height) / 2, 8, height, 4);
        brush.fill();
      }
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser]);
  return (
    <div className={`waveform ${active ? "is-live" : ""}`}>
      <div className="waveform-rest" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <canvas
        ref={canvas}
        width="640"
        height="160"
        aria-label={active ? "Live microphone volume" : "Microphone idle"}
      />
    </div>
  );
}
