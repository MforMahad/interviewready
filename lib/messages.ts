/** Every error the app can show, in Roman Urdu. */
export const MESSAGES = {
  bad_request: "Kuch ghalat ho gaya. Page refresh karke dobara koshish karein.",
  name_required: "Apna pehla naam likhein.",
  consent_required: "Aage barhne ke liye ijazat dena zaroori hai.",
  free_used: "Aap ka free interview ho chuka hai. Mazeed practice ke liye plan lein.",
  code_invalid: "Yeh access code sahi nahi hai. Dobara check karein.",
  code_expired: "Aap ke access code ke 30 din poore ho gaye hain.",
  code_other_device: "Yeh code doosre phone par chal raha hai. WhatsApp par humein batayein.",
  code_used_today: "Aaj ka interview ho chuka hai. Kal dobara practice karein.",
  ip_limit: "Is internet connection se aaj bohat interviews ho chuke hain. Kal dobara koshish karein.",
  quota_today: "Aaj ke interviews poore ho gaye hain. Kal dobara koshish karein.",
  busy: "Abhi bohat log interview de rahe hain. Thori der baad dobara koshish karein.",
  expired: "Interview ka waqt khatam ho gaya. Shuru se Start dabayein, aap ke jawab mehfooz hain.",
  too_large: "Recording bohat bari hai. Dobara record karein.",
  network: "Internet ka masla hai. Aap ki recording mehfooz hai, dobara koshish karein.",
  server_error: "Kuch ghalat ho gaya. Thori der baad dobara koshish karein.",
  mic_denied: "Mic ki ijazat nahi mili. Browser settings mein is site ke liye mic allow karein.",
  mic_failed: "Mic nahi chal saka. Doosri apps band karke dobara koshish karein.",
  too_short: "Recording bohat choti hai. Dobara record karein.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" && value in MESSAGES;

export const CONSENT_TEXT =
  "Main ijazat deta/deti hoon ke meri recording aur jawab ka text AI processing ke liye Groq (USA) ko bheja jaye. " +
  "Audio save nahi hoti. Jawab ka text 30 din baad delete ho jata hai. " +
  "Groq aam tor par data save nahi karta, lekin technical masle ya abuse ki jaanch ke liye 30 din tak rakh sakta hai.";
