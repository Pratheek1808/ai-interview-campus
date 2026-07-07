"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CATEGORY_LABELS } from "@/lib/templates";
import InterviewerCharacter, { type CharacterState } from "@/components/interviewer-character";

interface Answered {
  question: string;
  answer: string | null;
  category: string;
}

type StartBody = { driveId: string } | { practice: Record<string, unknown> };

/* Minimal typings for the Web Speech API (not in lib.dom for all TS configs) */
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } };
}

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function InterviewRunner({
  startBody,
  hasResume,
  title,
  subtitle,
}: {
  startBody: StartBody;
  hasResume: boolean;
  title: string;
  subtitle: string;
}) {
  const router = useRouter();
  const [resumeReady, setResumeReady] = useState(hasResume);
  const [uploading, setUploading] = useState(false);
  const [phase, setPhase] = useState<"idle" | "running" | "finishing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [interviewId, setInterviewId] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("");
  const [index, setIndex] = useState(0);
  const [total, setTotal] = useState(0);
  const [history, setHistory] = useState<Answered[]>([]);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // ---- Voice mode ----
  const [voiceOn, setVoiceOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(true);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef("");
  const voiceOnRef = useRef(true);
  const lastSpokenRef = useRef<string | null>(null);
  voiceOnRef.current = voiceOn;

  const stopListening = useCallback(() => {
    if (recRef.current) {
      recRef.current.onend = null;
      recRef.current.onresult = null;
      try {
        recRef.current.abort();
      } catch {
        /* already stopped */
      }
      recRef.current = null;
    }
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setMicSupported(false);
      return;
    }
    stopListening();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setSpeaking(false);

    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscriptRef.current += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      setAnswer((finalTranscriptRef.current + interim).trimStart());
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setMicSupported(false);
      }
      setListening(false);
    };
    rec.onend = () => setListening(false);
    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [stopListening]);

  const speak = useCallback(
    (text: string) => {
      if (typeof speechSynthesis === "undefined") return;
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices();
      utterance.voice =
        voices.find((v) => v.lang === "en-IN") ??
        voices.find((v) => v.lang.startsWith("en-")) ??
        null;
      utterance.rate = 1;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => {
        setSpeaking(false);
        // Hands-free: once the interviewer finishes asking, start listening.
        if (voiceOnRef.current) startListening();
      };
      utterance.onerror = () => setSpeaking(false);
      speechSynthesis.speak(utterance);
    },
    [startListening]
  );

  // Speak each new question once, when it appears.
  useEffect(() => {
    if (phase !== "running" || !question || !voiceOn) return;
    if (lastSpokenRef.current === question) return;
    lastSpokenRef.current = question;
    speak(question);
  }, [question, phase, voiceOn, speak]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      stopListening();
    };
  }, [stopListening]);

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    if (!next) {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      setSpeaking(false);
      stopListening();
    } else if (question) {
      lastSpokenRef.current = question;
      speak(question);
    }
  }

  async function uploadResume(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/resume", { method: "POST", body: form });
    const body = await res.json().catch(() => ({}));
    setUploading(false);
    if (!res.ok) {
      setError(body.error ?? "Upload failed");
      return;
    }
    setResumeReady(true);
  }

  async function start() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/interview/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(startBody),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Could not start the interview");
      return;
    }
    setInterviewId(body.interviewId);
    setTotal(body.total);
    setHistory(body.answered ?? []);
    if (body.question) {
      setQuestion(body.question);
      setCategory(body.category ?? "");
      setIndex(body.index);
      setPhase("running");
    } else {
      // Resumed with everything answered — go straight to evaluation.
      await finish(body.interviewId);
    }
  }

  async function submitAnswer() {
    if (!interviewId || !question) return;
    stopListening();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/interview/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ interviewId, answer }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Failed to submit answer");
      return;
    }
    setHistory((h) => [...h, { question, answer, category }]);
    setAnswer("");
    finalTranscriptRef.current = "";
    if (body.done) {
      await finish(interviewId);
      return;
    }
    setQuestion(body.question);
    setCategory(body.category ?? "");
    setIndex(body.index);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  async function finish(id: string) {
    stopListening();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setPhase("finishing");
    setError(null);
    const res = await fetch("/api/interview/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ interviewId: id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Evaluation failed");
      setPhase("running");
      return;
    }
    router.push(`/student/reports/${body.reportId}`);
  }

  if (!resumeReady) {
    return (
      <div className="card mx-auto max-w-xl">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        <div className="mt-4 rounded-lg border-2 border-dashed border-slate-300 p-6 text-center">
          <p className="font-medium">Upload your resume (PDF) to begin</p>
          <p className="mt-1 text-sm text-slate-500">
            It is parsed once and reused for every future drive — the interviewer asks about
            your actual projects and skills.
          </p>
          <input
            type="file"
            accept="application/pdf"
            onChange={uploadResume}
            disabled={uploading}
            className="input mt-4"
          />
          {uploading && <p className="mt-2 text-sm text-slate-500">Parsing your resume…</p>}
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  if (phase === "idle") {
    return (
      <div className="card mx-auto max-w-xl text-center">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        <ul className="mx-auto mt-4 max-w-md space-y-1 text-left text-sm text-slate-600">
          <li>🗣️ The AI interviewer speaks each question out loud.</li>
          <li>🎤 It listens — just talk, and your words appear as your answer.</li>
          <li>🔍 Vague answers get cross-questioned, like a real interview.</li>
          <li>💾 You can leave and resume later; progress is saved.</li>
          <li>📊 At the end you get a scored report with model answers.</li>
        </ul>
        <p className="mx-auto mt-3 max-w-md text-left text-xs text-slate-400">
          Voice needs Chrome or Edge and mic permission — you can always type instead.
        </p>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button onClick={start} disabled={busy} className="btn mt-5">
          {busy ? "Preparing your first question…" : "Start interview"}
        </button>
      </div>
    );
  }

  if (phase === "finishing") {
    return (
      <div className="card mx-auto max-w-xl text-center">
        <h1 className="text-xl font-bold">Evaluating your interview…</h1>
        <p className="mt-2 text-sm text-slate-600">
          Scoring every answer against the standard rubric and writing model answers. This takes
          up to a minute.
        </p>
        <div className="skeleton mx-auto mt-6 h-2 w-48 rounded" />
        <div className="skeleton mx-auto mt-2 h-2 w-32 rounded" style={{ animationDelay: "0.2s" }} />
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  const characterState: CharacterState = busy
    ? "thinking"
    : speaking
      ? "speaking"
      : listening
        ? "listening"
        : "idle";

  const statusLabel =
    characterState === "thinking"
      ? "Thinking about your answer…"
      : characterState === "speaking"
        ? "Asking a question…"
        : characterState === "listening"
          ? "Listening to you…"
          : "Waiting for your answer";

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold">{title}</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={toggleVoice}
            className={`btn-outline px-3 py-1.5 text-xs ${voiceOn ? "" : "opacity-60"}`}
            title="Toggle spoken questions and mic"
          >
            {voiceOn ? "🔊 Voice on" : "🔇 Voice off"}
          </button>
          <span className="text-sm text-slate-500">Question {index + 1}</span>
        </div>
      </div>
      <div className="h-1.5 w-full rounded bg-slate-200">
        <div
          className="h-1.5 rounded transition-all"
          style={{
            width: `${Math.min(100, ((index + 1) / total) * 100)}%`,
            backgroundColor: "var(--accent)",
          }}
        />
      </div>

      <div className="grid gap-5 md:grid-cols-[250px_1fr]">
        {/* The interviewer, standing on their stage */}
        <div className="stage">
          <InterviewerCharacter state={characterState} />
          <span className="stage-status">
            <span className={`stage-status-dot ${characterState === "listening" ? "live" : ""}`} />
            {statusLabel}
          </span>
        </div>

        <div className="min-w-0 space-y-4">
          {/* Question in a speech bubble from the character */}
          <div key={index} className="bubble">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                Q{index + 1} · {CATEGORY_LABELS[category] ?? category}
                {category === "follow-up" && " — digging into your last answer"}
              </p>
              {speaking && (
                <span className="sound-bars" title="Interviewer is speaking">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
              )}
            </div>
            <p className="mt-1.5 text-lg font-medium leading-snug">{question}</p>
          </div>

          {/* Answer area */}
          <div className="card">
            <div className="flex items-start gap-2">
              <button
                onClick={listening ? stopListening : startListening}
                disabled={busy}
                className={`mic-btn ${listening ? "mic-live" : ""}`}
                title={listening ? "Stop listening" : "Answer by voice"}
              >
                {listening ? "🎤" : "🎙️"}
              </button>
              <textarea
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  finalTranscriptRef.current = e.target.value.endsWith(" ")
                    ? e.target.value
                    : e.target.value + " ";
                }}
                rows={4}
                placeholder={
                  listening ? "Listening… speak your answer" : "Speak using the mic, or type your answer…"
                }
                className="input"
                disabled={busy}
              />
            </div>
            {listening && (
              <p className="mt-1 text-xs font-medium text-red-500">
                ● Listening — click the mic or Submit when you&apos;re done
              </p>
            )}
            {!micSupported && (
              <p className="mt-1 text-xs text-amber-600">
                Mic unavailable (browser support or permission) — type your answer instead.
              </p>
            )}
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-3 flex items-center gap-3">
              <button onClick={submitAnswer} disabled={busy || !answer.trim()} className="btn">
                {busy ? (
                  <>
                    Interviewer is thinking
                    <span className="typing-dots ml-1">
                      <span />
                      <span />
                      <span />
                    </span>
                  </>
                ) : (
                  "Submit answer"
                )}
              </button>
              <button
                onClick={() => interviewId && finish(interviewId)}
                disabled={busy || history.length === 0}
                className="btn-outline"
                title="Finish early — unanswered questions score zero"
              >
                End interview now
              </button>
            </div>
          </div>

          {/* Earlier Q&A, tucked away so the stage stays clean */}
          {history.length > 0 && (
            <details className="card p-0">
              <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-slate-600 hover:text-slate-900">
                Previous questions ({history.length})
              </summary>
              <div className="space-y-3 border-t border-slate-100 p-4">
                {history.map((h, i) => (
                  <div key={i} className="chat-history space-y-2">
                    <div className="rounded-xl bg-slate-100 px-3 py-2">
                      <p className="text-xs font-semibold text-slate-400">
                        Q{i + 1} · {CATEGORY_LABELS[h.category] ?? h.category}
                      </p>
                      <p className="mt-0.5 text-sm">{h.question}</p>
                    </div>
                    <div className="ml-6 rounded-xl border border-slate-100 px-3 py-2">
                      <p className="whitespace-pre-wrap text-sm text-slate-700">
                        {h.answer || "(no answer)"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
      <div ref={bottomRef} />
    </div>
  );
}
