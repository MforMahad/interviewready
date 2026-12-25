import assert from "node:assert/strict";
import { test } from "node:test";
import { isInAppBrowser, pickMimeType } from "../lib/browser.ts";
import { payLink, shareLink } from "../lib/whatsapp.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A155F";
const KHTML = "AppleWebKit/537.36 (KHTML, like Gecko)";
const SAFARI = `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`;
const CHROME = `${ANDROID}) ${KHTML} Chrome/140.0.0.0 Mobile Safari/537.36`;

test("in-app browsers are caught and real browsers are not", () => {
  for (const ua of [
    `${IPHONE} Mobile/15E148 Instagram 380.0.0.0`,
    `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]`,
    `${IPHONE} Mobile/15E148 musical_ly_38.0.0 BytedanceWebview`,
    `${IPHONE} Mobile/15E148`,
    `${ANDROID}; wv) ${KHTML} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 trill_380`,
    `${ANDROID}; wv) ${KHTML} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/500]`,
  ]) assert.equal(isInAppBrowser(ua), true, ua);
  for (const ua of [
    SAFARI,
    CHROME,
    `${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
    `${ANDROID}) ${KHTML} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${KHTML} Chrome/140.0.0.0 Safari/537.36`,
  ]) assert.equal(isInAppBrowser(ua), false, ua);
});

test("iPhone records mp4, Android webm, and unknown support falls back", () => {
  assert.equal(pickMimeType(SAFARI, () => true), "audio/mp4");
  assert.equal(pickMimeType(CHROME, () => true), "audio/webm;codecs=opus");
  assert.equal(pickMimeType(CHROME, (t) => t === "audio/mp4"), "audio/mp4");
  assert.equal(pickMimeType(CHROME, () => false), undefined);
});

test("WhatsApp links", () => {
  assert.match(decodeURIComponent(shareLink(7, "https://x.pk")), /7\/10.*https:\/\/x\.pk/);
  assert.match(decodeURIComponent(payLink("Ali", "+92 300 1234567")!), /^https:\/\/wa\.me\/923001234567\?text=.*Rs 399.*Ali/);
  assert.equal(payLink("Ali", ""), null);
});
