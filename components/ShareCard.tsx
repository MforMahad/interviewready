import { useState } from "react";
import { Button } from "./ui";
export function ShareCard({
  name,
  score,
  onShare,
}: {
  name: string;
  score: number;
  onShare: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function share() {
    setBusy(true);
    try {
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      const styles = getComputedStyle(document.body);
      const headline = styles.getPropertyValue("--font-headline");
      const text = styles.getPropertyValue("--font-text");
      ctx.fillStyle = "#14213D";
      ctx.fillRect(0, 0, 1080, 1920);
      ctx.fillStyle = "#CFE3F2";
      ctx.font = `800 58px ${headline}`;
      ctx.fillText("InterviewReady", 80, 140);
      ctx.strokeStyle = "#CFE3F2";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(80, 200);
      ctx.lineTo(1000, 200);
      ctx.stroke();
      ctx.font = `600 44px ${text}`;
      ctx.fillText("MY INTERVIEW SCORE", 80, 450);
      const firstName = name.trim().split(/\s+/)[0] || "Applicant";
      ctx.font = `800 90px ${headline}`;
      ctx.fillText(firstName, 80, 610, 920);
      ctx.fillStyle = "#FFB703";

      ctx.textAlign = "center";
      ctx.font = `900 350px ${headline}`;
      ctx.fillText(String(score), 540, 1080);
      ctx.fillStyle = "#CFE3F2";
      ctx.font = `700 66px ${headline}`;
      ctx.fillText("OUT OF 10", 540, 1200);
      ctx.textAlign = "left";
      ctx.font = `800 70px ${headline}`;
      ctx.fillText("My next call?", 80, 1580);
      ctx.fillText("With more confidence.", 80, 1670);
      ctx.font = `500 44px ${text}`;
      ctx.fillText("Call centre interview practice.", 80, 1800);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject()), "image/png"),
      );
      const file = new File([blob], "interview-ready-score.png", {
        type: "image/png",
      });
      if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], title: "My interview score" });
      else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setMessage("Card saved. You can share it now.");
      }
      onShare();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setMessage("Could not create your card. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="share-panel">
      <div>
        <span className="eyebrow">SHARE YOUR SCORE</span>
        <h2>Your score. Your progress.</h2>
        <p>Only your first name and score. Your answers stay private.</p>
      </div>
      <div className="share-preview" aria-label="Share card preview">
        <b>InterviewReady</b>
        <span>{name.trim().split(/\s+/)[0]}</span>
        <strong>
          {score}
          <small>/10</small>
        </strong>
        <span>My next call? With more confidence.</span>
      </div>
      <Button onClick={share} disabled={busy}>
        {busy ? "Creating card..." : "Share or save score card"}
      </Button>
      <p role="status">{message}</p>
    </section>
  );
}
