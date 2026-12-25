import { SAFE_BETTER_ANSWERS } from "./facts.ts";
import type { Scorecard } from "./schema.ts";

/**
 * This is practice, so no result may sound like a real employer's reply.
 * Catches HR, selection, or anyone promising to get in touch.
 */
export const SAFE_TIP =
  "Rozana ek sawal ka jawab record karein, phir sun kar usay thora aur wazeh banayein.";

const EMPLOYER =
  /\bHR\b|human resources?|\b(our|the|humari|hamari|hiring|recruitment) (hiring |recruitment )?(team|department|manager)\b|\bhiring\b|\brecruit|shortlist|\bselect(ed|ion)\b|offer letter|\b(agl[aeiy]+|aglay|next) (stage|round)/iu;

const CONTACT =
  /\b(ra+bta|contact|inform|notify|email|e-mail|feedback|result|update|call|phone)\b[^.!?]{0,40}\b(kar ?enge|kar ?ein ?ge|kare ?ga|karegi|denge|dein ?ge|dega|degi|bata ?enge|aayeg[ai]|ayeg[ai]|mile ?g[ai]|milay ?g[ai]|kiya jaye ?ga|kiya jayega)\b|\b(we|they|someone|our team)('ll| will)\b[^.!?]{0,40}\b(contact|call|email|inform|reach|get back|get in touch|let you know)\b|\b(hum|ham) aap ?ko\b|\bagle (hafte|week)\b|\bye(h)? interview complete\b|\binterview (complete|mukammal) ho/iu;

const soundsLikeEmployer = (text: string) => EMPLOYER.test(text) || CONTACT.test(text);

/** A role-play answer may offer the customer a call back; that is good practice. */
const betterAnswerIsBad = (text: string) =>
  /\b(HR|hiring|recruitment) (team|department|manager)\b|shortlist|you (are|have been) selected/i.test(text);

export function mentionsHiring(card: Scorecard): boolean {
  return (
    soundsLikeEmployer(card.next_step_roman_urdu) ||
    card.mistakes.some((m) => soundsLikeEmployer(m.why_roman_urdu)) ||
    betterAnswerIsBad(card.better_answer)
  );
}

/** Last resort after two bad replies: replace only the offending parts. */
export function removeHiring<T extends Scorecard>(card: T): T {
  return {
    ...card,
    mistakes: card.mistakes.filter((m) => !soundsLikeEmployer(m.why_roman_urdu)),
    better_answer: betterAnswerIsBad(card.better_answer)
      ? SAFE_BETTER_ANSWERS[card.weakest_question - 1]
      : card.better_answer,
    next_step_roman_urdu: soundsLikeEmployer(card.next_step_roman_urdu)
      ? SAFE_TIP
      : card.next_step_roman_urdu,
  };
}
