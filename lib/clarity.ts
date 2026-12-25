/**
 * Decides whether an answer was heard well enough to score.
 * Volume is measured on the phone (0 to 1). Everything else is from Whisper.
 */

/** Below this the mic heard practically nothing, so don't even upload. */
export const SILENT_LEVEL = 0.004;
/** Quiet, but possibly fine: Whisper then has to be more certain. */
export const LOW_LEVEL = 0.012;
export const FRAME_MS = 50;
export const MIN_CLEAR_ANSWERS = 4;
/** Failed tries before "Skip this question" appears. */
export const TRIES_BEFORE_SKIP = 2;

/** Average of the loudest second, so pauses don't make an answer look quiet. */
export function speechLevel(frames: number[]): number {
  const loudest = [...frames].sort((a, b) => b - a).slice(0, 1000 / FRAME_MS);
  return loudest.length ? loudest.reduce((sum, f) => sum + f, 0) / loudest.length : 0;
}

export type Heard = {
  text: string;
  noSpeechProb: number | null;
  avgLogprob: number | null;
  /** null when the phone couldn't measure volume. */
  level: number | null;
};

export function assessAnswer(heard: Heard): "clear" | "unclear" | "not_english" {
  const noSpeech = heard.noSpeechProb ?? 0;
  const confidence = heard.avgLogprob ?? 0;
  const quiet = heard.level !== null && heard.level < LOW_LEVEL;

  if (heard.level !== null && heard.level < SILENT_LEVEL) return "unclear";
  if (noSpeech > 0.6 || confidence < -1) return "unclear";
  if (noSpeech > 0.4 && confidence < -0.7) return "unclear";
  if (quiet && (noSpeech > 0.3 || confidence < -0.6)) return "unclear";
  // Whisper turns noise into stock phrases such as "Thank you."
  if (words(heard.text).length < 3 || STOCK_PHRASE.test(heard.text.trim())) return "unclear";
  return looksEnglish(heard.text) ? "clear" : "not_english";
}

const STOCK_PHRASE =
  /^(thank you( so much| very much)?( for watching)?|thanks for watching|please subscribe.*|see you (in the )?next (time|video))[.!]*$/i;

// Only words that are not also English ("main", "to", "the" and "is" are left out).
const URDU = new Set(
  ("hai hain hoon hun mein mera meri mere aap apna apni apne kya kyun kyunke nahi nahin aur ka ki ke ko " +
    "tha thi raha rahi rahe karta karti karte karna kar kiya hota hoti hote hona ho gaya gayi bohat bahut " +
    "acha achi theek lekin magar yeh ye woh wo mujhe mujh hum humein hamara jo se par liye saath sath wala " +
    "wali phir abhi kuch koi agar jee ji naam kaam sal saal").split(" "),
);
const ENGLISH = new Set(
  ("a an the i i'm im i've ive my me we our you your he she it is am are was were be been have has had do " +
    "does did and or but so because to of in on at for from with as by about after before since than that " +
    "this these those not no yes can could will would should want like there they their what which who when " +
    "where how very also now then if any some more just").split(" "),
);

/** False only when the text clearly isn't English. Names never count against it. */
export function looksEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const latin = text.match(/\p{Script=Latin}/gu) ?? [];
  if (letters.length && latin.length / letters.length < 0.8) return false;

  const all = words(text);
  const urdu = all.filter((word) => URDU.has(word)).length;
  const english = all.filter((word) => ENGLISH.has(word)).length;
  if (urdu >= 2 && urdu > english) return false;
  return !(all.length >= 10 && english / all.length < 0.08);
}

function words(text: string): string[] {
  return text.toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
}

/** For the mic check: a 0-100 bar on a decibel scale, plus a plain word. */
export function describeVolume(level: number): { percent: number; label: string } {
  const decibels = 20 * Math.log10(Math.max(level, 1e-6));
  const percent = Math.round(Math.min(100, Math.max(2, ((decibels + 55) / 40) * 100)));
  if (level < SILENT_LEVEL) return { percent, label: "Too quiet" };
  return { percent, label: level < LOW_LEVEL ? "Low" : "Good" };
}
