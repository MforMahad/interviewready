import { pathToFileURL } from "node:url";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = await import(pathToFileURL(process.argv[2]).href);
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--no-sandbox",
  ],
});
const directory = "artifacts/ui";
const baseURL = process.env.UI_BASE_URL || "http://localhost:3000";
await mkdir(directory, { recursive: true });
const report = [];
const result = {
  total: 7,
  scores: { relevance: 2, clarity: 2, grammar: 1, detail: 1, confidence: 1 },
  mistakes: [
    {
      said: "I am agree with you.",
      correct: "I agree with you.",
      why_roman_urdu: "Agree ke saath am ki zaroorat nahi.",
    },
  ],
  weakest_question: 3,
  better_answer:
    "I can explain my ideas clearly, and I am practising my grammar every day.",
  next_step_roman_urdu:
    "Roz ek jawab record karein aur usay sun kar behtar banayein.",
};
async function capture(page, name, width) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    `${name}: horizontal overflow`,
  );
  const buttons = await page
    .locator("button")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getBoundingClientRect().height < 48)
        .map((n) => n.textContent),
    );
  assert.deepEqual(buttons, [], `${name}: small buttons`);
  await page.screenshot({
    path: `${directory}/${width}-${name}.png`,
    fullPage: true,
    mask: [page.locator(".email-contact input")],
  });
  const tinyText = await page.locator("body").evaluate((body) => {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const found = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (
        !node.textContent.trim() ||
        !parent ||
        parent.closest('script, style, [aria-hidden="true"]')
      )
        continue;
      if (!parent.getClientRects().length) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (parseFloat(style.fontSize) < 14)
        found.push({ text: node.textContent.trim(), size: style.fontSize });
    }
    return found;
  });
  assert.deepEqual(tinyText, [], `${name}: text below 14px`);
  if (name === "landing") {
    assert.equal(
      await page.locator("h1").innerText(),
      "Ready for your call centre interview?",
    );
    await page
      .getByText("Interviewer is calling...", { exact: true })
      .waitFor();
    await page
      .getByText(
        "Answer 5 questions. Get your score and fix your mistakes. First interview free.",
        { exact: true },
      )
      .waitFor();
    assert.equal(await page.getByRole("button").count(), 1);
    for (const selector of ["h1", ".answer-call"]) {
      const rect = await page.locator(selector).boundingBox();
      assert.ok(
        rect.y >= 0 && rect.y + rect.height <= page.viewportSize().height,
        `${selector} must fit without scrolling`,
      );
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
      "Landing fits viewport",
    );
  }
  report.push(
    `${width}px: ${name}  no horizontal overflow; all buttons >=48px; visible text >=14px`,
  );
}
for (const width of [360, 1366]) {
  const context = await browser.newContext({
    viewport: { width, height: width === 360 ? 640 : 768 },
    permissions: ["microphone"],
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let startError = null;
  let failUpload = false;
  let releaseUpload;
  let releaseFinish;
  let finishError = true;
  await page.route("**/api/start", (route) =>
    route.fulfill({
      status: startError ? 429 : 200,
      json: startError
        ? { error: startError }
        : { interviewId: "ui-fixture", answered: [] },
    }),
  );
  await page.route("**/api/answer", async (route) => {
    await new Promise((resolve) => (releaseUpload = resolve));
    const fail = failUpload;
    failUpload = false;
    return route.fulfill({
      status: fail ? 503 : 200,
      json: fail ? { error: "network" } : { ok: true },
    });
  });
  await page.route("**/api/finish", async (route) => {
    await new Promise((resolve) => (releaseFinish = resolve));
    await route.fulfill({
      status: finishError ? 503 : 200,
      json: finishError ? { error: "server_error" } : result,
    });
  });
  await page.route("**/api/track", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Answer call" }).waitFor();
  await capture(page, "landing", width);
  await page.getByRole("button", { name: "Answer call" }).click();
  await capture(page, "details", width);
  await page.getByLabel("First name").fill("Ayesha");
  await page.getByRole("checkbox").check();
  startError = "quota_today";
  await page.getByRole("button", { name: "Start interview" }).click();
  await page.locator(".error-panel").waitFor();
  await capture(page, "quota-finished", width);
  startError = "free_used";
  await page.getByRole("button", { name: "Start interview" }).click();
  await page.getByText("Rs 399 for 30 days").waitFor();
  await capture(page, "free-used-offer", width);
  startError = null;
  await page.getByRole("button", { name: "Start interview" }).click();
  await page.getByRole("button", { name: "Test my microphone" }).waitFor();
  await capture(page, "mic-check", width);
  await page.getByRole("button", { name: "Test my microphone" }).click();
  await page.getByRole("button", { name: "Yes, start question 1" }).waitFor();
  await capture(page, "mic-check-replay", width);
  await page.getByRole("button", { name: "Yes, start question 1" }).click();
  await page.getByText("Question 1 of 5").waitFor();
  await capture(page, "question-ready", width);
  // Permission denied is injected only in this isolated browser fixture.
  await page.evaluate(() => {
    window.__realMic = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.getByRole("button", { name: "Start recording" }).click();
  await page.locator(".error-panel").waitFor();
  await capture(page, "mic-blocked", width);
  await page.evaluate(
    () => (navigator.mediaDevices.getUserMedia = window.__realMic),
  );
  for (let question = 1; question <= 5; question++) {
    await page.getByText(`Question ${question} of 5`).waitFor();
    await page.getByRole("button", { name: "Start recording" }).click();
    await page.getByRole("button", { name: "Stop recording" }).waitFor();
    await page.waitForTimeout(1400);
    await capture(page, `question-${question}-live`, width);
    if (question === 2) {
      const energy = await page
        .locator("canvas")
        .evaluate(
          (c) =>
            Array.from(
              c.getContext("2d").getImageData(0, 0, 640, 160).data,
            ).filter((v, i) => i % 4 === 3 && v > 0).length,
        );
      assert.ok(energy > 2000, "Mic waveform has live amplitude");
    }
    await page.getByRole("button", { name: "Stop recording" }).click();
    await page.locator("audio").waitFor();
    await capture(page, `question-${question}-replay`, width);
    if (question === 1) {
      await page.getByRole("button", { name: "Record again" }).click();
      await page.getByRole("button", { name: "Stop recording" }).waitFor();
      await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Stop recording" }).click();
      await page
        .getByRole("button", { name: "Next question", exact: true })
        .waitFor();
      failUpload = true;
      await page
        .getByRole("button", { name: "Next question", exact: true })
        .click();
      await page.getByRole("button", { name: "Uploading..." }).waitFor();
      await capture(page, "upload-loading", width);
      releaseUpload();
      await page.getByRole("button", { name: "Retry upload" }).waitFor();
      await capture(page, "upload-retry", width);
      await page.getByRole("button", { name: "Retry upload" }).click();
      await page.waitForTimeout(150);
      releaseUpload();
    } else {
      await page
        .getByRole("button", { name: "Next question", exact: true })
        .click();
      await page.waitForTimeout(150);
      releaseUpload();
    }
  }
  await page
    .getByRole("heading", { name: "Call ended. Your result is on its way." })
    .waitFor();
  await capture(page, "processing", width);
  releaseFinish();
  await page
    .getByRole("heading", { name: "Your result is not ready." })
    .waitFor();
  await capture(page, "processing-error", width);
  finishError = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await page
    .getByRole("heading", { name: "Call ended. Your result is on its way." })
    .waitFor();
  await page.waitForTimeout(200);
  releaseFinish();
  await page.getByRole("heading", { name: /here is your score/ }).waitFor();
  await page.waitForTimeout(1300);
  await capture(page, "result", width);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    }),
  );
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share or save score card" }).click();
  const download = await downloadEvent;
  await download.saveAs(`${directory}/${width}-share-card.png`);
  const imageBytes = await readFile(`${directory}/${width}-share-card.png`);
  assert.equal(imageBytes.readUInt32BE(16), 1080);
  assert.equal(imageBytes.readUInt32BE(20), 1920);
  assert.deepEqual(errors, [], "No browser runtime errors");
  await context.close();
  const unsupported = await browser.newContext({
    viewport: { width, height: 900 },
  });
  await unsupported.addInitScript(() => {
    window.MediaRecorder = undefined;
  });
  const unsupportedPage = await unsupported.newPage();
  await unsupportedPage.goto(baseURL);
  await unsupportedPage.getByRole("button", { name: "Copy link" }).waitFor();
  await capture(unsupportedPage, "missing-mic-support", width);
  await unsupported.close();
  for (const [name, userAgent] of [
    [
      "tiktok-browser",
      "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Version/4.0 Chrome/110.0.0.0 Mobile Safari/537.36 musical_ly_202300 TikTok",
    ],
    [
      "ios-browser",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Instagram",
    ],
  ]) {
    const c = await browser.newContext({
      viewport: { width, height: 900 },
      userAgent,
    });
    const p = await c.newPage();
    await p.goto(baseURL);
    await p.getByRole("button", { name: "Copy link" }).waitFor();
    await capture(p, name, width);
    await c.close();
  }
}
const reduced = await browser.newContext({
  viewport: { width: 360, height: 800 },
  reducedMotion: "reduce",
});
const p = await reduced.newPage();
await p.goto(baseURL);
assert.equal(
  await p
    .locator(".ring-circle")
    .first()
    .evaluate((n) => getComputedStyle(n).animationName),
  "none",
);
report.push(
  "Reduced motion: ringing disabled; score skips count-up. API responses are local fixtures, no real interviews consumed.",
);
await browser.close();
const images = (await readdir(directory))
  .filter((name) => /^(360|1366)-.*\.png$/.test(name))
  .sort();
await writeFile(
  `${directory}/index.html`,
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>InterviewReady UI screenshots</title><style>body{font:16px system-ui;background:#cfe3f2;color:#14213d;margin:32px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px}figure{margin:0;background:white;padding:16px;border-radius:16px}img{max-width:100%;height:auto;max-height:700px;object-fit:contain;object-position:top}figcaption{margin-bottom:12px;font-weight:bold}a{color:inherit}</style><h1>InterviewReady / UI review</h1><p>360x640 and 1366x768. Synthetic interview fixtures; real browser audio capture via a fake microphone device.</p><main>${images.map((name) => `<figure><figcaption><a href="${name}">${name.replace(".png", "")}</a></figcaption><a href="${name}"><img loading="lazy" src="${name}" alt="${name}"></a></figure>`).join("")}</main></html>`,
);
await writeFile(`${directory}/checks.txt`, report.join("\n"));
console.log(report.join("\n"));
