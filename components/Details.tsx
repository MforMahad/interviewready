import { useState } from "react";
import type { Interview } from "@/hooks/useInterview";
import { CONSENT_TEXT } from "@/lib/messages";
import { Offer } from "./Offer";
import { Button, ErrorText } from "./ui";

export function Details({ interview }: { interview: Interview }) {
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  return (
    <div className="screen-card details-screen space-y-6">
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void interview.begin(code, consent);
        }}
      >
        <span className="eyebrow">CALL SETUP</span>
        <h1 className="screen-heading">Before we start.</h1>
        <p className="muted">Enter your first name to begin.</p>
        <label className="block space-y-1">
          <span className="font-semibold">First name</span>
          <input
            required
            maxLength={40}
            autoComplete="given-name"
            className="w-full rounded-lg border border-gray-400 p-3"
            value={interview.name}
            onChange={(event) => interview.setName(event.target.value)}
          />
        </label>
        <label className="block space-y-1">
          <span className="font-semibold">Access code (optional)</span>
          <input
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            className="w-full rounded-lg border border-gray-400 p-3"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <label className="flex gap-3">
          <input
            required
            type="checkbox"
            className="mt-1 size-5 shrink-0"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span className="text-sm">{CONSENT_TEXT}</span>
        </label>
        <ErrorText code={interview.errorCode} />
        <Button
          type="submit"
          disabled={interview.sending || interview.retryInSeconds > 0}
        >
          {interview.sending ? "Starting..." : "Start interview"}
        </Button>
      </form>
      {interview.showOffer && <Offer interview={interview} />}
    </div>
  );
}
