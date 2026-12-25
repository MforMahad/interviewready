"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { ErrorCode } from "@/lib/messages";
import { MAX_SECONDS, QUESTIONS } from "@/lib/questions";
import { recordings } from "@/lib/recordings";
import type { InterviewResult } from "@/lib/schema";
import { payLink, shareLink } from "@/lib/whatsapp";
import { useRecorder } from "./useRecorder";

export type Step = "landing" | "details" | "question" | "scoring" | "result";

const SAVED_RESULT = "interview-result";
/** Errors where buying (or renewing) the plan is the useful next step. */
const OFFER_ERRORS: ErrorCode[] = ["free_used", "code_expired"];

/** The whole interview flow. Components only read this and call its actions. */
export function useInterview() {
  const [step, setStep] = useState<Step>("landing");
  const [name, setName] = useState("");
  const [interviewId, setInterviewId] = useState("");
  const [question, setQuestion] = useState(1);
  const { audio, audioUrl, setAudio } = useAudio();
  const [result, setResult] = useState<InterviewResult | null>(null);
  const [sending, setSending] = useState(false);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [retryInSeconds, setRetryInSeconds] = useState(0);

  useEffect(() => {
    if (retryInSeconds <= 0) return;
    const timer = setTimeout(() => setRetryInSeconds((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [retryInSeconds]);

  // Phones often reload the tab after WhatsApp opens; bring the result back.
  useEffect(() => {
    const restore = () => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(SAVED_RESULT) ?? "null");
        if (!saved) return;
        setName(saved.name);
        setResult(saved.result);
        setStep("result");
      } catch {}
    };
    restore();
  }, []);

  const recorder = useRecorder(
    MAX_SECONDS,
    useCallback(
      (recorded: Blob) => {
        setAudio(recorded);
        setErrorCode(null);
        void recordings.save(interviewId, question, recorded);
      },
      [interviewId, question, setAudio],
    ),
  );

  /** Runs one request at a time and turns failures into a message. */
  async function attempt(action: () => Promise<void>) {
    if (sending) return;
    setSending(true);
    setErrorCode(null);
    try {
      await action();
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError("server_error");
      setErrorCode(known.code);
      setRetryInSeconds(known.retryAfterSeconds);
      // Starting again continues the same interview with its saved answers.
      if (known.code === "expired") setStep("details");
    } finally {
      setSending(false);
    }
  }

  async function goToQuestion(id: string, next: number) {
    if (next > QUESTIONS.length) {
      setStep("scoring");
      const finished = await api.finish(id);
      try {
        sessionStorage.setItem(SAVED_RESULT, JSON.stringify({ name, result: finished }));
      } catch {}
      void recordings.clear();
      setResult(finished);
      setStep("result");
      return;
    }
    setAudio(await recordings.load(id, next));
    setQuestion(next);
    setStep("question");
  }

  return {
    step,
    name,
    setName,
    question,
    questionText: QUESTIONS[question - 1],
    questionCount: QUESTIONS.length,
    maxSeconds: MAX_SECONDS,
    recorder,
    audioUrl,
    result,
    sending,
    errorCode,
    retryInSeconds,
    showOffer: errorCode !== null && OFFER_ERRORS.includes(errorCode),
    payUrl: payLink(name),

    /** From the landing page, or for a new interview after a result. */
    openDetails: () => {
      try {
        sessionStorage.removeItem(SAVED_RESULT);
      } catch {}
      setErrorCode(null);
      setStep("details");
    },

    begin: (code: string, consent: boolean) =>
      attempt(async () => {
        const started = await api.start({ name, code, consent });
        setInterviewId(started.interviewId);
        const next = QUESTIONS.findIndex((_, i) => !started.answered.includes(i + 1));
        await goToQuestion(started.interviewId, next === -1 ? QUESTIONS.length + 1 : next + 1);
      }),

    /** Also the retry button: the recording is kept until this succeeds. */
    sendAnswer: () =>
      attempt(async () => {
        if (!audio) return;
        await api.answer(interviewId, question, audio);
        void recordings.remove(interviewId, question);
        setAudio(null);
        await goToQuestion(interviewId, question + 1);
      }),

    retryScoring: () => attempt(() => goToQuestion(interviewId, QUESTIONS.length + 1)),

    getShareUrl: () => shareLink(result?.total ?? 0, window.location.origin),
    trackShare: () => api.track("shared"),
    trackPay: () => api.track("clicked_pay"),
  };
}

export type Interview = ReturnType<typeof useInterview>;

/** The current recording plus a URL to replay it. */
function useAudio() {
  const [recording, setRecording] = useState<{ audio: Blob; url: string } | null>(null);
  const lastUrl = useRef<string | null>(null);
  const setAudio = useCallback((audio: Blob | null) => {
    if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    lastUrl.current = audio ? URL.createObjectURL(audio) : null;
    setRecording(audio && lastUrl.current ? { audio, url: lastUrl.current } : null);
  }, []);
  return { audio: recording?.audio ?? null, audioUrl: recording?.url ?? null, setAudio };
}
