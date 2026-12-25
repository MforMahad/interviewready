/** Short, plain-English interface errors. */
export const MESSAGES = {
  bad_request: "Something went wrong. Refresh the page and try again.",
  name_required: "Enter your first name.",
  consent_required: "Please give consent to continue.",
  free_used:
    "You have used your free interview. Get a plan to keep practising.",
  code_invalid: "This access code is not valid. Check it and try again.",
  code_expired: "Your 30-day access code has expired.",
  code_other_device:
    "This code is in use on another phone. Contact us by email.",
  code_used_today: "You have done today's interview. Try again tomorrow.",
  ip_limit:
    "This internet connection has reached today's interview limit. Try again tomorrow.",
  quota_today: "Today's interviews are full. Try again tomorrow.",
  busy: "We are busy right now. Please try again shortly.",
  expired:
    "Your interview has timed out. Start again to continue with your saved answers.",
  too_large: "This recording is too large. Please record again.",
  network: "Connection problem. Your recording is safe. Try uploading again.",
  server_error: "Something went wrong. Please try again shortly.",
  mic_denied:
    "Microphone access is blocked. Allow it for this site in your browser settings.",
  mic_failed: "The microphone could not start. Close other apps and try again.",
  too_short: "This recording is too short. Please record again.",
  unclear: "We couldn't hear you clearly. Please record again.",
  not_english: "Please answer in English. Record your answer again.",
  unclear_limit:
    "We still couldn't hear you clearly. Skip this question to continue.",
  too_unclear: "Fewer than 4 answers were clear, so there is no score.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" && value in MESSAGES;

export const CONSENT_TEXT =
  "I agree that my recording and the text of my answers will be sent to Groq (USA) for AI processing. " +
  "Audio is not stored. The text of my answers is deleted after 30 days. " +
  "Groq usually does not store data, but may keep it for up to 30 days to investigate technical issues or abuse.";
