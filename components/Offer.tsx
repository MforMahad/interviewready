import type { Interview } from "@/hooks/useInterview";
import { PLAN_DAYS, PRICE_RS } from "@/lib/whatsapp";
import { primary } from "./ui";

export function Offer({ interview }: { interview: Interview }) {
  return (
    <section className="space-y-3 rounded-lg border border-gray-400 p-4">
      <h2 className="text-xl font-bold">
        Rs {PRICE_RS} mein {PLAN_DAYS} din practice
      </h2>
      <p>Rozana ek interview. Payment ke baad WhatsApp par access code milega.</p>
      {interview.payUrl ? (
        <a
          className={primary}
          href={interview.payUrl}
          target="_blank"
          rel="noopener"
          onClick={interview.trackPay}
        >
          WhatsApp par plan lein
        </a>
      ) : (
        <p className="text-red-800">WhatsApp number set nahi hai.</p>
      )}
    </section>
  );
}
