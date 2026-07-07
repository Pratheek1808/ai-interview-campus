import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  evaluatedInterviews,
  countedAttempts,
  summarize,
  topWeaknesses,
  batchMemberIds,
  assignedPairs,
} from "@/lib/analytics";

function ReadinessBar({ ready, borderline, needsWork }: { ready: number; borderline: number; needsWork: number }) {
  const total = ready + borderline + needsWork;
  if (!total) return <div className="h-2 w-full rounded bg-slate-100" />;
  return (
    <div className="meter flex h-2 w-full overflow-hidden rounded">
      <div className="bg-green-500" style={{ width: `${(ready / total) * 100}%` }} />
      <div className="bg-amber-400" style={{ width: `${(borderline / total) * 100}%` }} />
      <div className="bg-red-400" style={{ width: `${(needsWork / total) * 100}%` }} />
    </div>
  );
}

const READINESS_BADGE: Record<string, string> = {
  ready: "bg-green-100 text-green-800",
  borderline: "bg-amber-100 text-amber-800",
  "needs-work": "bg-red-100 text-red-700",
};

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string }>;
}) {
  const { q, sort } = await searchParams;
  const admin = await requireUser("admin");
  const conn = db();
  const instId = admin.institution_id;

  const all = evaluatedInterviews(instId);
  const counted = countedAttempts(all);
  const overall = summarize(counted);
  const weaknesses = topWeaknesses(counted);
  const assignments = assignedPairs(instId);

  // ---- Batch readiness overview ----
  const batches = conn.prepare(
    "SELECT id, name FROM batches WHERE institution_id = ? ORDER BY created_at DESC"
  ).all(instId) as unknown as { id: string; name: string }[];

  const batchStats = batches.map((b) => {
    const members = new Set(batchMemberIds(b.id));
    const rows = counted.filter((r) => members.has(r.user_id));
    // completion = completed (student,drive) pairs / assigned pairs for members
    let assignedCount = 0;
    for (const m of members) assignedCount += assignments.get(m)?.size ?? 0;
    const summary = summarize(rows);
    return {
      ...b,
      members: members.size,
      summary,
      completion: assignedCount ? Math.round((rows.length / assignedCount) * 100) : null,
    };
  });

  // ---- Company-readiness breakdown ----
  const drives = conn.prepare(
    "SELECT id, name, company FROM drives WHERE institution_id = ? AND status != 'draft' ORDER BY created_at DESC"
  ).all(instId) as unknown as { id: string; name: string; company: string }[];
  const driveStats = drives.map((d) => {
    const rows = counted.filter((r) => r.drive_id === d.id);
    return { ...d, summary: summarize(rows) };
  });

  // ---- Improvement tracking: average score by attempt number ----
  const byAttempt = new Map<number, number[]>();
  for (const r of all) {
    if (!byAttempt.has(r.attempt)) byAttempt.set(r.attempt, []);
    byAttempt.get(r.attempt)!.push(r.score);
  }
  const attemptTrend = [...byAttempt.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([attempt, scores]) => ({
      attempt,
      avg: Math.round(scores.reduce((s, v) => s + v, 0) / scores.length),
      n: scores.length,
    }));

  // ---- Per-student roster (searchable/sortable) ----
  const students = conn.prepare(
    "SELECT id, name, roll_number FROM users WHERE institution_id = ? AND role = 'student' ORDER BY name"
  ).all(instId) as unknown as { id: string; name: string; roll_number: string | null }[];

  let roster = students.map((s) => {
    const mine = counted.filter((r) => r.user_id === s.id);
    const attempts = all.filter((r) => r.user_id === s.id).length;
    const avg = mine.length ? Math.round(mine.reduce((sum, r) => sum + r.score, 0) / mine.length) : null;
    const readiness = mine.length
      ? (["ready", "borderline", "needs-work"] as const).reduce((best, level) =>
          mine.filter((r) => r.readiness === level).length >
          mine.filter((r) => r.readiness === best).length
            ? level
            : best
        , "needs-work" as "ready" | "borderline" | "needs-work")
      : null;
    const last = all.filter((r) => r.user_id === s.id).at(-1)?.completed_at ?? null;
    return { ...s, avg, attempts, readiness, last, drivesDone: mine.length };
  });

  if (q) {
    const needle = q.toLowerCase();
    roster = roster.filter(
      (s) => s.name.toLowerCase().includes(needle) || (s.roll_number ?? "").toLowerCase().includes(needle)
    );
  }
  if (sort === "score") roster.sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  else if (sort === "attempts") roster.sort((a, b) => b.attempts - a.attempts);
  else if (sort === "activity") roster.sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Cohort Analytics</h1>
        <div className="flex gap-2">
          <a href="/api/export/batch-summary" className="btn-outline">
            Export batch summary (CSV)
          </a>
          <a href="/api/export/all-reports" className="btn-outline">
            Export all reports (CSV)
          </a>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="card">
          <p className="text-sm text-slate-500">Avg score (counted attempts)</p>
          <p className="stat-number mt-1 text-3xl font-bold">{overall.avgScore ?? "—"}</p>
        </div>
        <div className="card">
          <p className="text-sm text-slate-500">Ready</p>
          <p className="stat-number mt-1 text-3xl font-bold text-green-600">
            {overall.total ? `${Math.round((overall.ready / overall.total) * 100)}%` : "—"}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-slate-500">Borderline</p>
          <p className="stat-number mt-1 text-3xl font-bold text-amber-500">
            {overall.total ? `${Math.round((overall.borderline / overall.total) * 100)}%` : "—"}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-slate-500">Needs work</p>
          <p className="stat-number mt-1 text-3xl font-bold text-red-500">
            {overall.total ? `${Math.round((overall.needsWork / overall.total) * 100)}%` : "—"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">Batch readiness overview</h2>
          <div className="mt-3 space-y-4">
            {batchStats.map((b) => (
              <div key={b.id}>
                <div className="flex items-center justify-between text-sm">
                  <Link href={`/admin/batches/${b.id}`} className="font-medium hover:underline">
                    {b.name}
                  </Link>
                  <span className="text-slate-500">
                    avg {b.summary.avgScore ?? "—"} · completion {b.completion === null ? "—" : `${b.completion}%`}
                  </span>
                </div>
                <div className="mt-1">
                  <ReadinessBar
                    ready={b.summary.ready}
                    borderline={b.summary.borderline}
                    needsWork={b.summary.needsWork}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {b.summary.ready} ready · {b.summary.borderline} borderline · {b.summary.needsWork} needs work
                  · {b.members} students
                </p>
              </div>
            ))}
            {batchStats.length === 0 && <p className="text-sm text-slate-500">No batches yet.</p>}
          </div>
        </div>

        <div className="card">
          <h2 className="font-semibold">Cohort weak areas</h2>
          <p className="mt-1 text-xs text-slate-500">
            Most common weaknesses across all evaluated interviews.
          </p>
          <div className="mt-3 space-y-2">
            {weaknesses.map((w) => (
              <div key={w.label} className="flex items-center gap-2 text-sm">
                <div className="w-40 shrink-0 truncate capitalize">{w.label}</div>
                <div className="h-4 flex-1 rounded bg-slate-100">
                  <div
                    className="meter h-4 rounded"
                    style={{
                      width: `${(w.count / weaknesses[0].count) * 100}%`,
                      backgroundColor: "var(--accent)",
                    }}
                  />
                </div>
                <span className="w-8 text-right text-slate-500">{w.count}</span>
              </div>
            ))}
            {weaknesses.length === 0 && (
              <p className="text-sm text-slate-500">No evaluations yet.</p>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="font-semibold">Company-readiness breakdown</h2>
          <div className="mt-3 space-y-4">
            {driveStats.map((d) => (
              <div key={d.id}>
                <div className="flex items-center justify-between text-sm">
                  <Link href={`/admin/drives/${d.id}`} className="font-medium hover:underline">
                    {d.name}
                  </Link>
                  <span className="text-slate-500">avg {d.summary.avgScore ?? "—"}</span>
                </div>
                <div className="mt-1">
                  <ReadinessBar
                    ready={d.summary.ready}
                    borderline={d.summary.borderline}
                    needsWork={d.summary.needsWork}
                  />
                </div>
              </div>
            ))}
            {driveStats.length === 0 && <p className="text-sm text-slate-500">No active drives yet.</p>}
          </div>
        </div>

        <div className="card">
          <h2 className="font-semibold">Improvement tracking</h2>
          <p className="mt-1 text-xs text-slate-500">Average score by attempt number, all drives.</p>
          <div className="mt-3 flex items-end gap-3">
            {attemptTrend.map((t) => (
              <div key={t.attempt} className="flex flex-col items-center gap-1">
                <span className="text-xs font-medium">{t.avg}</span>
                <div
                  className="meter-y w-10 rounded-t"
                  style={{ height: `${t.avg * 1.2}px`, backgroundColor: "var(--accent)" }}
                />
                <span className="text-xs text-slate-500">#{t.attempt}</span>
                <span className="text-[10px] text-slate-400">{t.n} tests</span>
              </div>
            ))}
            {attemptTrend.length === 0 && <p className="text-sm text-slate-500">No evaluations yet.</p>}
          </div>
        </div>
      </div>

      <div className="card p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="font-semibold">Per-student drill-down</h2>
          <form className="flex gap-2" method="get">
            <input name="q" defaultValue={q} placeholder="Search name / roll no." className="input w-56" />
            <select name="sort" defaultValue={sort} className="input w-40">
              <option value="">Sort: name</option>
              <option value="score">Sort: avg score</option>
              <option value="attempts">Sort: attempts</option>
              <option value="activity">Sort: last activity</option>
            </select>
            <button className="btn-outline">Apply</button>
          </form>
        </div>
        <table className="w-full border-t border-slate-200">
          <thead>
            <tr>
              <th className="th">Student</th>
              <th className="th">Roll no.</th>
              <th className="th">Avg score</th>
              <th className="th">Readiness</th>
              <th className="th">Drives done</th>
              <th className="th">Attempts</th>
              <th className="th">Last activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {roster.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="td">
                  <Link href={`/admin/students/${s.id}`} className="font-medium hover:underline">
                    {s.name}
                  </Link>
                </td>
                <td className="td">{s.roll_number ?? "—"}</td>
                <td className="td">{s.avg ?? "—"}</td>
                <td className="td">
                  {s.readiness ? (
                    <span className={`badge ${READINESS_BADGE[s.readiness]}`}>{s.readiness}</span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="td">{s.drivesDone}</td>
                <td className="td">{s.attempts}</td>
                <td className="td">{s.last ? s.last.slice(0, 16).replace("T", " ") : "—"}</td>
              </tr>
            ))}
            {roster.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={7}>
                  No students found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
