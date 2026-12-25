import { transcribe, type Transcript } from "@/lib/ai";
import { db } from "@/lib/db";
import { audioCost } from "@/lib/limits";
import { QUESTIONS } from "@/lib/questions";
import { fail, failFrom, getDevice, isUuid } from "@/lib/request";

export const maxDuration = 90;

// 45 seconds is about 200 KB, or 720 KB if a phone ignores our bitrate.
const MAX_BYTES = 1_000_000;

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > MAX_BYTES + 10_000) {
      return fail("too_large", 413);
    }
    const device = await getDevice();
    const form = await request.formData().catch(() => null);
    const interview = form?.get("interviewId");
    const question = Number(form?.get("question"));
    const audio = form?.get("audio");
    if (
      !device ||
      !isUuid(interview) ||
      !Number.isInteger(question) ||
      question < 1 ||
      question > QUESTIONS.length ||
      !(audio instanceof File) ||
      audio.size === 0
    ) {
      return fail("bad_request", 400);
    }
    if (audio.size > MAX_BYTES) return fail("too_large", 413);

    const claim = await db.claimAnswer(interview, device, question);
    if (claim === "done") return Response.json({ ok: true });
    if (claim === "busy") return fail("busy", 409, 5);
    if (claim === "expired") return fail("expired", 410);
    if (claim !== "ok") return fail("bad_request", 404);

    // The audio only ever lives in this request's memory.
    let transcript: Transcript;
    try {
      transcript = await transcribe({ audio, filename: filenameFor(audio.type) });
    } catch (error) {
      await db.releaseAnswer(interview, question);
      throw error;
    }

    const seconds = Math.max(transcript.durationSeconds ?? 0, 10);
    await db.saveAnswer(
      interview,
      question,
      isSilence(transcript) ? "" : transcript.text,
      seconds,
      audioCost(seconds),
    );
    return Response.json({ ok: true });
  } catch (error) {
    return failFrom(error);
  }
}

/** Whisper invents words for silence. These are its own usual cut-offs. */
function isSilence({ noSpeechProb, avgLogprob }: Transcript): boolean {
  return (noSpeechProb ?? 0) > 0.6 && (avgLogprob ?? 0) < -1;
}

/** Groq reads the format from the file extension. */
function filenameFor(type: string): string {
  if (type.includes("mp4")) return "answer.mp4";
  if (type.includes("ogg")) return "answer.ogg";
  return "answer.webm";
}
