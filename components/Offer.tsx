import { useRef, useState } from "react";
import type { Interview } from "@/hooks/useInterview";
import { CONTACT_EMAIL, PLAN_DAYS, PRICE_RS } from "@/lib/contact";
import { Button, primary } from "./ui";

export function Offer({ interview }: { interview: Interview }) {
  const field = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopyStatus("Email copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setCopyStatus(
        document.execCommand("copy")
          ? "Email copied."
          : "Select and copy the email address.",
      );
    }
  }
  return (
    <section className="offer-card space-y-3">
      <span className="eyebrow">KEEP PRACTISING</span>
      <h2 className="text-xl font-bold">
        Rs {PRICE_RS} for {PLAN_DAYS} days
      </h2>
      <p>One interview a day.</p>
      {interview.payUrl ? (
        <>
          <a
            className={primary}
            href={interview.payUrl}
            onClick={interview.trackPay}
          >
            Get 30 days for Rs 399
          </a>
          <div className="email-contact">
            <input
              ref={field}
              readOnly
              aria-label="Contact email"
              value={CONTACT_EMAIL}
            />
            <Button variant="secondary" onClick={copyEmail}>
              Copy email
            </Button>
          </div>
          <p role="status">{copyStatus}</p>
          <p>
            We&apos;ll reply with payment details. Your access code comes after
            we confirm your payment.
          </p>
        </>
      ) : (
        <p className="muted">Email contact is not set up yet.</p>
      )}
    </section>
  );
}
