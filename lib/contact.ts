export const PRICE_RS = 399;
export const PLAN_DAYS = 30;
export const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ?? "";

export function payLink(email = CONTACT_EMAIL): string | null {
  const address = email.trim();
  if (!address || /[\r\n]/.test(address)) return null;
  const subject = "InterviewReady 30-day pass";
  const body =
    "Hi, I want the 30-day pass for Rs 399. Please send me the payment details.";
  return `mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
