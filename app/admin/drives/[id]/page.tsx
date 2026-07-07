import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CATEGORY_LABELS, type DriveConfig } from "@/lib/templates";
import { setDriveStatus, assignBatches, nudgePendingStudents } from "../../actions";
import type { Evaluation } from "@/lib/anthropic";

export default async function DriveDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await requireUser("admin");
  const conn = db();

  const drive = conn.prepare(
    "SELECT * FROM drives WHERE id = ? AND institution_id = ?"
  ).get(id, admin.institution_id) as unknown as {
    id: string; name: string; company: string; role: string; status: "draft" | "active" | "closed";
    config_json: string; opens_at: string | null; closes_at: string | null;
    max_attempts: number; score_policy: string;
  } | undefined;
  if (!drive) notFound();

  const config = JSON.parse(drive.config_json) as DriveConfig;

  const allBatches = conn.prepare(
    "SELECT id, name FROM batches WHERE institution_id = ? ORDER BY created_at DESC"
  ).all(admin.institution_id) as unknown as { id: string; name: string }[];

  const assigned = new Set(
    (conn.prepare("SELECT batch_id FROM drive_batches WHERE drive_id = ?").all(id) as unknown as {
      batch_id: string;
    }[]).map((r) => r.batch_id)
  );

  const students = conn.prepare(
    `SELECT DISTINCT u.id, u.name, u.roll_number
     FROM drive_batches db
     JOIN batch_students bs ON bs.batch_id = db.batch_id
     JOIN users u ON u.id = bs.user_id
     WHERE db.drive_id = ? ORDER BY u.name`
  ).all(id) as unknown as { id: string; name: string; roll_number: string | null }[];

  const interviews = conn.prepare(
    `SELECT user_id, status, evaluation_json, attempt FROM interviews WHERE drive_id = ? ORDER BY completed_at ASC`
  ).all(id) as unknown as { user_id: string; status: string; evaluation_json: string | null; attempt: number }[];

  const byUser = new Map<string, { attempts: number; bestScore: number | null; inProgress: boolean }>();
  for (const s of students) byUser.set(s.id, { attempts: 0, bestScore: null, inProgress: false });
  for (const iv of interviews) {
    const entry = byUser.get(iv.user_id);
    if (!entry) continue;
    if (iv.status === "in_progress") entry.inProgress = true;
    else {
      entry.attempts++;
      if (iv.evaluation_json) {
        const score = (JSON.parse(iv.evaluation_json) as Evaluation).overallScore;
        entry.bestScore = entry.bestScore === null ? score : Math.max(entry.bestScore, score);
      }
    }
  }
  const completed = [...byUser.values()].filter((v) => v.attempts > 0).length;

  const statusAction = async (formData: FormData) => {
    "use server";
    await setDriveStatus(id, formData.get("status") as "draft" | "active" | "closed");
  };
  const assignAction = assignBatches.bind(null, id);
  const nudgeAction = nudgePendingStudents.bind(null, id);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/drives" className="text-sm text-slate-500 hover:underline">
          ← Drives
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{drive.name}</h1>
          <span className="badge bg-slate-100 text-slate-700">{drive.status}</span>
        </div>
        <p className="text-sm text-slate-500">
          {drive.company} · {drive.role} · difficulty {config.difficulty} · adaptive length (up to{" "}
          {config.questionCount} questions) · rounds: {config.rounds.map((r) => CATEGORY_LABELS[r] ?? r).join(", ")}
        </p>
        <p className="text-sm text-slate-500">
          Window: {drive.opens_at?.replace("T", " ") ?? "anytime"} → {drive.closes_at?.replace("T", " ") ?? "no deadline"} ·
          max {drive.max_attempts} attempt(s), {drive.score_policy} score counts
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <form action={statusAction}>
          {drive.status !== "active" && (
            <button name="status" value="active" className="btn">
              {drive.status === "draft" ? "Publish (make active)" : "Reopen"}
            </button>
          )}
          {drive.status === "active" && (
            <button name="status" value="closed" className="btn-outline">
              Close drive
            </button>
          )}
        </form>
        <form action={nudgeAction}>
          <button className="btn-outline">Send reminder to pending students</button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">Assigned batches</h2>
          <form action={assignAction} className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-3">
              {allBatches.map((b) => (
                <label key={b.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <input type="checkbox" name="batches" value={b.id} defaultChecked={assigned.has(b.id)} />
                  {b.name}
                </label>
              ))}
              {allBatches.length === 0 && <p className="text-sm text-slate-500">No batches created yet.</p>}
            </div>
            <button className="btn-outline">Save assignment</button>
          </form>
        </div>

        <div className="card">
          <h2 className="font-semibold">Completion</h2>
          <p className="mt-2 text-3xl font-bold">
            {completed}
            <span className="text-base font-normal text-slate-500"> / {students.length} students</span>
          </p>
          <div className="mt-2 h-2 w-full rounded bg-slate-100">
            <div
              className="meter h-2 rounded"
              style={{
                width: students.length ? `${(completed / students.length) * 100}%` : 0,
                backgroundColor: "var(--accent)",
              }}
            />
          </div>
        </div>
      </div>

      <div className="card p-0">
        <h2 className="px-4 py-3 font-semibold">Students</h2>
        <table className="w-full border-t border-slate-200">
          <thead>
            <tr>
              <th className="th">Student</th>
              <th className="th">Roll no.</th>
              <th className="th">Attempts</th>
              <th className="th">Best score</th>
              <th className="th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => {
              const st = byUser.get(s.id)!;
              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="td">
                    <Link href={`/admin/students/${s.id}`} className="font-medium hover:underline">
                      {s.name}
                    </Link>
                  </td>
                  <td className="td">{s.roll_number ?? "—"}</td>
                  <td className="td">{st.attempts}</td>
                  <td className="td">{st.bestScore ?? "—"}</td>
                  <td className="td">
                    {st.attempts > 0 ? (
                      <span className="badge bg-green-100 text-green-800">Completed</span>
                    ) : st.inProgress ? (
                      <span className="badge bg-amber-100 text-amber-800">In progress</span>
                    ) : (
                      <span className="badge bg-slate-100 text-slate-600">Not started</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {students.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={5}>
                  No students assigned yet — assign batches above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
