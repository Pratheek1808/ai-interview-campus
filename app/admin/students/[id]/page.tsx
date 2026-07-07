import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Evaluation } from "@/lib/anthropic";

const READINESS_BADGE: Record<string, string> = {
  ready: "bg-green-100 text-green-800",
  borderline: "bg-amber-100 text-amber-800",
  "needs-work": "bg-red-100 text-red-700",
};

export default async function StudentDrillDown({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await requireUser("admin");
  const conn = db();

  const student = conn.prepare(
    "SELECT id, name, email, roll_number FROM users WHERE id = ? AND institution_id = ? AND role = 'student'"
  ).get(id, admin.institution_id) as unknown as
    | { id: string; name: string; email: string; roll_number: string | null }
    | undefined;
  if (!student) notFound();

  const batches = conn.prepare(
    "SELECT b.name FROM batches b JOIN batch_students bs ON bs.batch_id = b.id WHERE bs.user_id = ?"
  ).all(id) as unknown as { name: string }[];

  const interviews = conn.prepare(
    `SELECT i.id, i.attempt, i.completed_at, i.evaluation_json, d.name AS drive_name, d.company
     FROM interviews i LEFT JOIN drives d ON d.id = i.drive_id
     WHERE i.user_id = ? AND i.status = 'evaluated'
     ORDER BY i.completed_at ASC`
  ).all(id) as unknown as {
    id: string; attempt: number; completed_at: string; evaluation_json: string;
    drive_name: string | null; company: string | null;
  }[];

  const scored = interviews.map((iv) => ({
    ...iv,
    ev: JSON.parse(iv.evaluation_json) as Evaluation,
  }));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/analytics" className="text-sm text-slate-500 hover:underline">
          ← Analytics
        </Link>
        <h1 className="text-2xl font-bold">{student.name}</h1>
        <p className="text-sm text-slate-500">
          {student.email} · Roll {student.roll_number ?? "—"} ·{" "}
          {batches.map((b) => b.name).join(", ") || "no batch"}
        </p>
      </div>

      {scored.length > 1 && (
        <div className="card">
          <h2 className="font-semibold">Score trend</h2>
          <div className="mt-3 flex items-end gap-2">
            {scored.map((iv, i) => (
              <div key={iv.id} className="flex flex-col items-center gap-1" title={iv.drive_name ?? "Practice"}>
                <span className="text-xs font-medium">{iv.ev.overallScore}</span>
                <div
                  className="meter-y w-8 rounded-t"
                  style={{ height: `${iv.ev.overallScore * 1.2}px`, backgroundColor: "var(--accent)" }}
                />
                <span className="text-[10px] text-slate-400">#{i + 1}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-0">
        <h2 className="px-4 py-3 font-semibold">Interview reports ({scored.length})</h2>
        <table className="w-full border-t border-slate-200">
          <thead>
            <tr>
              <th className="th">Drive</th>
              <th className="th">Attempt</th>
              <th className="th">Score</th>
              <th className="th">Readiness</th>
              <th className="th">Completed</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {scored.map((iv) => (
              <tr key={iv.id} className="hover:bg-slate-50">
                <td className="td font-medium">{iv.drive_name ?? "Free practice"}</td>
                <td className="td">{iv.attempt}</td>
                <td className="td">{iv.ev.overallScore}</td>
                <td className="td">
                  <span className={`badge ${READINESS_BADGE[iv.ev.readiness]}`}>{iv.ev.readiness}</span>
                </td>
                <td className="td">{iv.completed_at?.slice(0, 16).replace("T", " ")}</td>
                <td className="td">
                  <Link
                    href={`/admin/students/${student.id}/reports/${iv.id}`}
                    className="text-sm font-medium hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    View report →
                  </Link>
                </td>
              </tr>
            ))}
            {scored.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={6}>
                  No evaluated interviews yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
