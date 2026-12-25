export type Platform = "ios" | "android" | "other";

export function getPlatform(userAgent: string): Platform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "other";
}

/** TikTok, Instagram, Facebook and other browsers that live inside an app. */
export function isInAppBrowser(userAgent: string): boolean {
  if (/FBAN|FBAV|FB_IAB|FBIOS|Instagram|BytedanceWebview|musical_ly|TikTok|trill_/i.test(userAgent)) {
    return true;
  }
  if (/Android/i.test(userAgent)) return /; wv\)/i.test(userAgent);
  // Real iPhone browsers all include "Safari/"; plain web views don't.
  return getPlatform(userAgent) === "ios" && !/Safari\//i.test(userAgent);
}

export function canRecord(): boolean {
  return (
    typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

/** Safari replays mp4 most reliably; Chrome's long-standing format is webm. */
export function pickMimeType(
  userAgent: string,
  isSupported: (type: string) => boolean,
): string | undefined {
  const safari =
    getPlatform(userAgent) === "ios" ||
    (/Safari\//.test(userAgent) && !/Chrome|Chromium|Android/.test(userAgent));
  const webm = ["audio/webm;codecs=opus", "audio/webm"];
  return (safari ? ["audio/mp4", ...webm] : [...webm, "audio/mp4"]).find(isSupported);
}
