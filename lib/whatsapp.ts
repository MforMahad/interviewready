export const PRICE_RS = 399;
export const PLAN_DAYS = 30;

export function shareLink(total: number, siteUrl: string): string {
  const text = `Maine InterviewReady par call centre mock interview diya aur ${total}/10 score aaya! Aap bhi free try karein: ${siteUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Null when the number isn't configured. */
export function payLink(name: string, number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER): string | null {
  const digits = number?.replace(/\D/g, "");
  if (!digits) return null;
  const text = `Assalam o Alaikum! Mujhe InterviewReady ka Rs ${PRICE_RS} wala ${PLAN_DAYS} din ka plan chahiye.${name ? ` Mera naam ${name} hai.` : ""}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
