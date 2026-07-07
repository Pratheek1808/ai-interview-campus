import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Evaluation } from "@/lib/anthropic";

const READINESS_BADGE: Record<string, string> = {
  ready: "bg-green-100 text-green-800",
  borderline: "bg-amber-100 text-amber-800",
  "needs-work": "bg-red-100 text-red-700",
};

export default async function ReportsPage() {
  const user = await requireUser("student");
  const rows = db().prepare(
    `SELECT i.id, i.attempt, i.completed_at, i.evaluation_json, d.name AS drive_name, d.company
     FROM interviews i LEFT JOIN drives d ON d.id = i.drive_id
     WHERE i.user_id = ? AND i.status = 'evaluated'
     ORDER BY i.completed_at DESC`
  ).all(user.id) as unknown as {
    id: string; attempt: number; completed_at: string; evaluation_json: string;
    drive_name: string | null; company: string | null;
  }[];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Reports</h1>
      {rows.length === 0 && (
        <p className="text-sm text-slate-600">No completed interviews yet.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => {
          const ev = JSON.parse(r.evaluation_json) as Evaluation;
          return (
            <Link key={r.id} href={`/student/reports/${r.id}`} className="card block hover:border-slate-300">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold">{r.drive_name ?? "Free practice"}</h2>
                  <p className="text-sm text-slate-500">
                    Attempt {r.attempt} · {r.completed_at?.slice(0, 16).replace("T", " ")}
                  </p>
                </div>
                <span className={`badge ${READINESS_BADGE[ev.readiness]}`}>{ev.readiness}</span>
              </div>
              <p className="mt-3 text-3xl font-bold">
                {ev.overallScore}
                <span className="text-base font-normal text-slate-400">/100</span>
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
