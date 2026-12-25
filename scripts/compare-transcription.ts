// Compares Whisper models on your own recordings.
//   npm run test:transcribe
//   npm run test:transcribe -- --language=en
//
// Put recordings in test-audio/. Optionally add a text file with the same name
// (ali.m4a + ali.txt) holding exactly what was said, to get a word error rate.
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AiRateLimitError, transcribe, type Transcript } from "../lib/ai.ts";

const DIR = process.env.TEST_AUDIO_DIR || "test-audio";
const MODELS = ["whisper-large-v3", "whisper-large-v3-turbo"];
// USD per audio hour, from https://console.groq.com/docs/speech-to-text
const PRICE_PER_HOUR: Record<string, number> = {
  "whisper-large-v3": 0.111,
  "whisper-large-v3-turbo": 0.04,
};
const MIN_BILLED_SECONDS = 10;
const AUDIO = /\.(flac|mp3|mp4|mpeg|mpga|m4a|ogg|opus|wav|webm)$/i;

type Run = Transcript & { ms: number; wer: number | null };

const languageArg = process.argv.find((a) => a.startsWith("--language="));
const language = languageArg?.split("=")[1] ?? "";

const files = (await readdir(DIR)).filter((f) => AUDIO.test(f)).sort();
if (!files.length) {
  console.error(`No recordings in ${DIR}/. Add some .m4a, .webm, .ogg or .mp3 files.`);
  process.exit(1);
}

const report = [
  "# Transcription comparison",
  "",
  `Language: ${language || "auto-detect"}`,
  "",
];
const totals = new Map(
  MODELS.map((m) => [m, { ms: 0, cost: 0, wers: [] as number[], ok: 0 }]),
);
let failed = false;
let stop = false;

for (const file of files) {
  if (stop) break;
  const audio = new Blob([await readFile(path.join(DIR, file))]);
  const reference = await readFile(
    path.join(DIR, file.replace(AUDIO, ".txt")),
    "utf8",
  ).catch(() => null);

  log(`## ${file}`, "");
  if (reference) log(`**Actually said:** ${reference.trim()}`, "");

  // The models have separate rate limits, so run them side by side.
  const results = await Promise.allSettled(
    MODELS.map((model) => run(model, file, audio, reference)),
  );

  results.forEach((result, i) => {
    const model = MODELS[i];
    if (result.status === "rejected") {
      failed = true;
      const error = result.reason;
      log(`**${model}:** FAILED: ${error instanceof Error ? error.message : error}`, "");
      if (error instanceof AiRateLimitError) {
        stop = true;
        log(
          error.daily
            ? "Daily quota finished. Try again tomorrow."
            : `Rate limited. Try again in ${error.retryAfterSeconds}s.`,
          "",
        );
      }
      return;
    }
    const r = result.value;
    const cost =
      (Math.max(r.durationSeconds ?? 0, MIN_BILLED_SECONDS) / 3600) *
      PRICE_PER_HOUR[model];
    const total = totals.get(model)!;
    total.ms += r.ms;
    total.cost += cost;
    total.ok++;
    if (r.wer !== null) total.wers.push(r.wer);

    log(
      `**${model}:** ${r.text || "(empty)"}`,
      "",
      `_${[
        `${r.durationSeconds?.toFixed(1) ?? "?"}s audio`,
        `${(r.ms / 1000).toFixed(1)}s to transcribe`,
        `detected ${r.language ?? "?"}`,
        `confidence ${r.avgLogprob?.toFixed(2) ?? "?"}`,
        `no-speech ${r.noSpeechProb?.toFixed(2) ?? "?"}`,
        ...(r.wer === null ? [] : [`word errors ${percent(r.wer)}`]),
      ].join(" | ")}_`,
      "",
    );
  });
}

log("## Summary", "", "| Model | Files | Avg time | Total cost | Avg word errors |", "| --- | --- | --- | --- | --- |");
for (const [model, t] of totals) {
  log(
    `| ${model} | ${t.ok}/${files.length} | ${t.ok ? (t.ms / t.ok / 1000).toFixed(1) + "s" : "-"} | $${t.cost.toFixed(5)} | ${
      t.wers.length ? percent(t.wers.reduce((a, b) => a + b, 0) / t.wers.length) : "no .txt files"
    } |`,
  );
}

const output = path.join(DIR, `results-${language || "auto"}.md`);
await writeFile(output, report.join("\n") + "\n", "utf8");
console.log(`\nSaved to ${output}`);
if (failed) process.exitCode = 1;

async function run(
  model: string,
  file: string,
  audio: Blob,
  reference: string | null,
): Promise<Run> {
  const started = performance.now();
  const transcript = await transcribe({
    audio,
    // WhatsApp voice notes are Ogg files named .opus, which Groq doesn't list.
    filename: file.replace(/\.opus$/i, ".ogg"),
    model,
    language,
    maxWaitSeconds: 30,
  });
  return {
    ...transcript,
    ms: performance.now() - started,
    wer: reference ? wordErrorRate(reference, transcript.text) : null,
  };
}

function log(...lines: string[]) {
  console.log(lines.join("\n"));
  report.push(...lines);
}

function percent(n: number) {
  return `${(n * 100).toFixed(0)}%`;
}

/** Word-level edit distance divided by the number of reference words. */
function wordErrorRate(reference: string, actual: string): number | null {
  const words = (s: string) =>
    s.toLowerCase().normalize("NFKC").replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const a = words(reference);
  const b = words(actual);
  if (!a.length) return null;
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  a.forEach((word, i) => {
    const next = [i + 1];
    b.forEach((other, j) => {
      next.push(
        Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (word === other ? 0 : 1)),
      );
    });
    row = next;
  });
  return row[b.length] / a.length;
}
