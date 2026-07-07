import Link from "next/link";
import { requireUser, getInstitution } from "@/lib/auth";
import { db } from "@/lib/db";
import { createBatch } from "../actions";

export default async function BatchesPage() {
  const admin = await requireUser("admin");
  const inst = getInstitution(admin.institution_id);

  const batches = db().prepare(
    `SELECT b.id, b.name, b.department, b.grad_year,
            (SELECT COUNT(*) FROM batch_students bs WHERE bs.batch_id = b.id) AS members,
            (SELECT COUNT(*) FROM invited_students i WHERE i.batch_id = b.id AND i.user_id IS NULL) AS pending
     FROM batches b WHERE b.institution_id = ? ORDER BY b.created_at DESC`
  ).all(admin.institution_id) as unknown as {
    id: string; name: string; department: string | null; grad_year: number | null; members: number; pending: number;
  }[];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Batches</h1>

      <div className="card">
        <h2 className="font-semibold">Student invite code</h2>
        <p className="mt-1 text-sm text-slate-600">
          Students sign up at <code className="rounded bg-slate-100 px-1">/join</code> with this
          code. If their email was pre-added to a batch, they land in it automatically.
        </p>
        <p className="mt-2 text-2xl font-mono font-bold tracking-widest" style={{ color: "var(--accent)" }}>
          {inst.invite_code}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Shareable link: <code>/join?code={inst.invite_code}</code>
        </p>
      </div>

      <div className="card">
        <h2 className="font-semibold">Create a batch</h2>
        <form action={createBatch} className="mt-3 grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="label">Batch name</label>
            <input name="name" required placeholder="2026 B.Tech CSE" className="input" />
          </div>
          <div>
            <label className="label">Department</label>
            <input name="department" placeholder="CSE" className="input" />
          </div>
          <div>
            <label className="label">Graduation year</label>
            <input name="gradYear" type="number" placeholder="2026" className="input" />
          </div>
          <div className="sm:col-span-4">
            <button className="btn">Create batch</button>
          </div>
        </form>
      </div>

      <div className="card p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200">
            <tr>
              <th className="th">Batch</th>
              <th className="th">Department</th>
              <th className="th">Year</th>
              <th className="th">Joined</th>
              <th className="th">Invited (pending)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {batches.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="td">
                  <Link href={`/admin/batches/${b.id}`} className="font-medium hover:underline">
                    {b.name}
                  </Link>
                </td>
                <td className="td">{b.department ?? "—"}</td>
                <td className="td">{b.grad_year ?? "—"}</td>
                <td className="td">{b.members}</td>
                <td className="td">{b.pending}</td>
              </tr>
            ))}
            {batches.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={5}>
                  No batches yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
