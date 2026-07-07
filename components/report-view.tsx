import { CATEGORY_LABELS } from "@/lib/templates";
import type { Evaluation, TranscriptEntry } from "@/lib/anthropic";

const READINESS_BADGE: Record<string, string> = {
  ready: "bg-green-100 text-green-800",
  borderline: "bg-amber-100 text-amber-800",
  "needs-work": "bg-red-100 text-red-700",
};

export default function ReportView({
  evaluation,
  transcript,
  heading,
  meta,
}: {
  evaluation: Evaluation;
  transcript: TranscriptEntry[];
  heading: string;
  meta: string;
}) {
  return (
    <div className="space-y-6">
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{heading}</h1>
            <p className="text-sm text-slate-500">{meta}</p>
          </div>
          <div className="text-right">
            <p className="stat-number text-4xl font-bold">
              {evaluation.overallScore}
              <span className="text-lg font-normal text-slate-400">/100</span>
            </p>
            <span className={`badge ${READINESS_BADGE[evaluation.readiness]}`}>
              {evaluation.readiness}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <h2 className="text-sm font-semibold text-green-700">Strengths</h2>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
            {evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}
            {evaluation.strengths.length === 0 && <li className="list-none text-slate-400">—</li>}
          </ul>
        </div>
        <div className="card">
          <h2 className="text-sm font-semibold text-red-700">Weak areas</h2>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
            {evaluation.weaknesses.map((s, i) => <li key={i}>{s}</li>)}
            {evaluation.weaknesses.length === 0 && <li className="list-none text-slate-400">—</li>}
          </ul>
        </div>
        <div className="card">
          <h2 className="text-sm font-semibold text-blue-700">What to do next</h2>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
            {evaluation.nextSteps.map((s, i) => <li key={i}>{s}</li>)}
            {evaluation.nextSteps.length === 0 && <li className="list-none text-slate-400">—</li>}
          </ul>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Question-by-question feedback</h2>
        {evaluation.perQuestion.map((pq, i) => {
          const entry = transcript[i];
          return (
            <div key={i} className="card space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">
                  Q{i + 1}. {pq.question}
                </p>
                <span className="badge bg-slate-100 text-slate-700 shrink-0">{pq.rating}/10</span>
              </div>
              {entry && (
                <p className="text-xs text-slate-400">
                  {CATEGORY_LABELS[entry.category] ?? entry.category}
                </p>
              )}
              {entry?.answer && (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                  <p className="text-xs font-semibold text-slate-400">Your answer</p>
                  <p className="mt-1 whitespace-pre-wrap">{entry.answer}</p>
                </div>
              )}
              <div className="text-sm">
                <p className="text-xs font-semibold text-slate-400">Feedback</p>
                <p className="mt-1">{pq.feedback}</p>
              </div>
              <div className="rounded-lg bg-green-50 p-3 text-sm text-green-900">
                <p className="text-xs font-semibold text-green-700">Model answer</p>
                <p className="mt-1">{pq.modelAnswer}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
