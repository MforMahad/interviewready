"use client";

import { useInterview } from "@/hooks/useInterview";
import { Details } from "./Details";
import { Landing } from "./Landing";
import { Question } from "./Question";
import { Result } from "./Result";
import { Scoring } from "./Scoring";

/** Chooses the screen. All logic lives in hooks/useInterview.ts. */
export function InterviewApp() {
  const interview = useInterview();
  switch (interview.step) {
    case "landing":
      return <Landing onStart={interview.openDetails} />;
    case "details":
      return <Details interview={interview} />;
    case "question":
      return <Question interview={interview} />;
    case "scoring":
      return <Scoring interview={interview} />;
    case "result":
      return <Result interview={interview} />;
  }
}
