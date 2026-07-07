"use client";

import { useState } from "react";
import { ROUND_OPTIONS, CATEGORY_LABELS } from "@/lib/templates";
import InterviewRunner from "../interview-runner";

export default function PracticeSetup({ hasResume }: { hasResume: boolean }) {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null);

  if (config) {
    return (
      <InterviewRunner
        startBody={{ practice: config }}
        hasResume={hasResume}
        title="Free practice interview"
        subtitle={`${config.company} — ${config.role} (${config.difficulty})`}
      />
    );
  }

  return (
    <div className="card mx-auto max-w-xl">
      <h1 className="text-xl font-bold">Free practice</h1>
      <p className="mt-1 text-sm text-slate-600">
        Practice anytime — not tied to a drive, doesn&apos;t count towards drive attempts, and
        never appears on the leaderboard.
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setConfig({
            company: f.get("company"),
            role: f.get("role"),
            difficulty: f.get("difficulty"),
            rounds: f.getAll("rounds"),
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Target company (style)</label>
            <input name="company" defaultValue="TCS" className="input" />
          </div>
          <div>
            <label className="label">Target role</label>
            <input name="role" defaultValue="Software Engineer" className="input" />
          </div>
          <div>
            <label className="label">Difficulty</label>
            <select name="difficulty" defaultValue="medium" className="input">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div className="flex items-end pb-1 text-xs text-slate-500">
            The interviewer decides how many questions to ask based on your answers.
          </div>
        </div>
        <div>
          <label className="label">Rounds</label>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-2 text-sm">
            {ROUND_OPTIONS.map((r) => (
              <label key={r} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="rounds"
                  value={r}
                  defaultChecked={r === "role-technical" || r === "behavioral"}
                />
                {CATEGORY_LABELS[r]}
              </label>
            ))}
          </div>
        </div>
        <button className="btn w-full">Start practice interview</button>
      </form>
    </div>
  );
}
