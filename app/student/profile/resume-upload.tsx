"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ResumeUpload({ hasResume }: { hasResume: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/resume", { method: "POST", body: form });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Upload failed");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <label className="label">{hasResume ? "Replace resume (PDF)" : "Upload resume (PDF)"}</label>
      <input type="file" accept="application/pdf" onChange={onFile} disabled={busy} className="input" />
      {busy && <p className="mt-2 text-sm text-slate-500">Parsing your resume…</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
