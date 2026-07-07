"use client";

import { useState } from "react";
import { TEMPLATES, ROUND_OPTIONS, getTemplate } from "@/lib/templates";
import { CATEGORY_LABELS } from "@/lib/templates";
import { createDrive } from "../../actions";

export default function DriveForm({ batches }: { batches: { id: string; name: string }[] }) {
  const [templateKey, setTemplateKey] = useState("tcs-nqt");
  const template = getTemplate(templateKey);

  return (
    <form action={createDrive} className="space-y-6">
      <input type="hidden" name="template" value={templateKey} />

      <div className="card">
        <h2 className="font-semibold">1. Pick a company template</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TEMPLATES.map((t) => (
            <button
              type="button"
              key={t.key}
              onClick={() => setTemplateKey(t.key)}
              className={`rounded-xl border p-3 text-left text-sm transition ${
                templateKey === t.key
                  ? "border-transparent ring-2 ring-offset-1"
                  : "border-slate-200 hover:border-slate-300"
              }`}
              style={templateKey === t.key ? { boxShadow: "0 0 0 2px var(--accent)" } : undefined}
            >
              <p className="font-semibold">{t.label}</p>
              <p className="mt-1 text-xs text-slate-500">{t.description}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="card" key={templateKey /* re-mount to re-apply template defaults */}>
        <h2 className="font-semibold">2. Configure (all defaults editable)</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Drive name</label>
            <input
              name="name"
              className="input"
              placeholder={`${template.company} — ${template.defaults.role}`}
            />
          </div>
          <div>
            <label className="label">Target company</label>
            <input name="company" defaultValue={template.company} className="input" />
          </div>
          <div>
            <label className="label">Target role</label>
            <input name="role" defaultValue={template.defaults.role} className="input" />
          </div>
          <div>
            <label className="label">Difficulty phase</label>
            <select name="difficulty" defaultValue={template.defaults.difficulty} className="input">
              <option value="easy">Easy — screening level</option>
              <option value="medium">Medium — standard campus round</option>
              <option value="hard">Hard — product-company bar (adds follow-ups)</option>
            </select>
          </div>
          <div className="flex items-end pb-1 text-xs text-slate-500">
            Interview length is adaptive — the AI interviewer keeps asking until it has a
            confident read on the candidate (bounded per template).
          </div>
          <div>
            <label className="label">Round structure</label>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-2 text-sm">
              {ROUND_OPTIONS.map((r) => (
                <label key={r} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="rounds"
                    value={r}
                    defaultChecked={template.defaults.rounds.includes(r)}
                  />
                  {CATEGORY_LABELS[r]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Opens at (optional)</label>
            <input name="opensAt" type="datetime-local" className="input" />
          </div>
          <div>
            <label className="label">Closes at (deadline, optional)</label>
            <input name="closesAt" type="datetime-local" className="input" />
          </div>
          <div>
            <label className="label">Max attempts per student</label>
            <input name="maxAttempts" type="number" min={1} max={10} defaultValue={1} className="input" />
          </div>
          <div>
            <label className="label">Which score counts</label>
            <select name="scorePolicy" defaultValue="best" className="input">
              <option value="best">Best score</option>
              <option value="latest">Latest score</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold">3. Assign to batches</h2>
        {batches.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No batches yet — you can assign later from the drive page.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-3">
            {batches.map((b) => (
              <label
                key={b.id}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <input type="checkbox" name="batches" value={b.id} />
                {b.name}
              </label>
            ))}
          </div>
        )}
      </div>

      <button className="btn">Create drive (as draft)</button>
    </form>
  );
}
