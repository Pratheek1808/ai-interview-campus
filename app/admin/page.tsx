import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function AdminDashboard() {
  const admin = await requireUser("admin");
  const conn = db();
  const inst = admin.institution_id;

  const students = (conn.prepare(
    "SELECT COUNT(*) AS n FROM users WHERE institution_id = ? AND role = 'student'"
  ).get(inst) as unknown as { n: number }).n;

  const invited = (conn.prepare(
    "SELECT COUNT(DISTINCT lower(email)) AS n FROM invited_students WHERE institution_id = ?"
  ).get(inst) as unknown as { n: number }).n;

  const joinedInvited = (conn.prepare(
    "SELECT COUNT(DISTINCT lower(email)) AS n FROM invited_students WHERE institution_id = ? AND user_id IS NOT NULL"
  ).get(inst) as unknown as { n: number }).n;

  const batches = conn.prepare(
    `SELECT b.id, b.name, b.department, b.grad_year,
            (SELECT COUNT(*) FROM batch_students bs WHERE bs.batch_id = b.id) AS members
     FROM batches b WHERE b.institution_id = ? ORDER BY b.created_at DESC`
  ).all(inst) as unknown as { id: string; name: string; department: string | null; grad_year: number | null; members: number }[];

  const drives = conn.prepare(
    `SELECT d.id, d.name, d.status, d.closes_at,
            (SELECT COUNT(DISTINCT bs.user_id) FROM drive_batches db JOIN batch_students bs ON bs.batch_id = db.batch_id WHERE db.drive_id = d.id) AS assigned,
            (SELECT COUNT(DISTINCT i.user_id) FROM interviews i WHERE i.drive_id = d.id AND i.status != 'in_progress') AS completed
     FROM drives d WHERE d.institution_id = ? ORDER BY d.created_at DESC LIMIT 8`
  ).all(inst) as unknown as { id: string; name: string; status: string; closes_at: string | null; assigned: number; completed: number }[];

  const now = new Date().toISOString();
  const overdue = drives.filter(
    (d) => d.status === "active" && d.closes_at && d.closes_at < now && d.completed < d.assigned
  );

  const joinRate = invited ? Math.round((joinedInvited / invited) * 100) : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Placement Cell Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-sm text-slate-500">Total students joined</p>
          <p className="stat-number mt-1 text-3xl font-bold">{students}</p>
        </div>
        <div className="card">
          <p className="text-sm text-slate-500">Students invited</p>
          <p className="stat-number mt-1 text-3xl font-bold">{invited}</p>
        </div>
        <div className="card">
          <p className="text-sm text-slate-500">Join rate</p>
          <p className="stat-number mt-1 text-3xl font-bold">{joinRate === null ? "—" : `${joinRate}%`}</p>
        </div>
      </div>

      {overdue.length > 0 && (
        <div className="card border-amber-300 bg-amber-50">
          <h2 className="font-semibold text-amber-800">Overdue drives</h2>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {overdue.map((d) => (
              <li key={d.id}>
                <Link className="underline" href={`/admin/drives/${d.id}`}>
                  {d.name}
                </Link>{" "}
                — {d.completed}/{d.assigned} completed, deadline passed ({d.closes_at})
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Batches</h2>
            <Link href="/admin/batches" className="text-sm font-medium" style={{ color: "var(--accent)" }}>
              Manage →
            </Link>
          </div>
          {batches.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No batches yet. Create one to start adding students.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {batches.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/admin/batches/${b.id}`} className="font-medium hover:underline">
                    {b.name}
                  </Link>
                  <span className="text-slate-500">{b.members} students</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent drives</h2>
            <Link href="/admin/drives" className="text-sm font-medium" style={{ color: "var(--accent)" }}>
              Manage →
            </Link>
          </div>
          {drives.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No drives yet. Create a company-targeted mock drive.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {drives.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/admin/drives/${d.id}`} className="font-medium hover:underline">
                    {d.name}
                  </Link>
                  <span className="text-slate-500">
                    {d.status} · {d.completed}/{d.assigned} done
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
