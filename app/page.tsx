import Link from "next/link";
import { InterviewApp } from "@/components/InterviewApp";

export default function Home() {
  return (
    <main className="app-shell">
      <header className="brand">
        <Link href="/" aria-label="InterviewReady home">
          <span className="brand-mark" aria-hidden="true">
            ir<span>.</span>
          </span>
          <span>
            Interview<span className="brand-light">Ready</span>
          </span>
        </Link>
      </header>
      <InterviewApp />
    </main>
  );
}
