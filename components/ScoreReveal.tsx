import { useEffect, useRef } from "react";
export function ScoreReveal({ score }: { score: number }) {
  const number = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    function tick(now: number) {
      const progress = Math.min((now - start) / 1100, 1);
      if (number.current)
        number.current.textContent = String(
          Math.round(score * (1 - Math.pow(1 - progress, 3))),
        );
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score]);
  return (
    <p className="big-score" aria-label={`${score} out of 10`}>
      <span ref={number} aria-hidden="true">
        {score}
      </span>
      <span aria-hidden="true">/10</span>
    </p>
  );
}
