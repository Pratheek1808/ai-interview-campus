import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  active: "bg-green-100 text-green-800",
  closed: "bg-red-100 text-red-700",
};

export default async function DrivesPage() {
  const admin = await requireUser("admin");
  const drives = db().prepare(
    `SELECT d.id, d.name, d.company, d.role, d.status, d.closes_at,
            (SELECT COUNT(DISTINCT bs.user_id) FROM drive_batches db JOIN batch_students bs ON bs.batch_id = db.batch_id WHERE db.drive_id = d.id) AS assigned,
            (SELECT COUNT(DISTINCT i.user_id) FROM interviews i WHERE i.drive_id = d.id AND i.status != 'in_progress') AS completed,
            (SELECT GROUP_CONCAT(b.name, ', ') FROM drive_batches db JOIN batches b ON b.id = db.batch_id WHERE db.drive_id = d.id) AS batch_names
     FROM drives d WHERE d.institution_id = ? ORDER BY d.created_at DESC`
  ).all(admin.institution_id) as unknown as {
    id: string; name: string; company: string; role: string; status: string; closes_at: string | null;
    assigned: number; completed: number; batch_names: string | null;
  }[];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mock Drives</h1>
        <Link href="/admin/drives/new" className="btn">
          + New drive
        </Link>
      </div>

      <div className="card p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200">
            <tr>
              <th className="th">Drive</th>
              <th className="th">Company / Role</th>
              <th className="th">Batches</th>
              <th className="th">Status</th>
              <th className="th">Completion</th>
              <th className="th">Deadline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {drives.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50">
                <td className="td">
                  <Link href={`/admin/drives/${d.id}`} className="font-medium hover:underline">
                    {d.name}
                  </Link>
                </td>
                <td className="td">
                  {d.company} · {d.role}
                </td>
                <td className="td max-w-48 truncate">{d.batch_names ?? "Not assigned"}</td>
                <td className="td">
                  <span className={`badge ${STATUS_BADGE[d.status]}`}>{d.status}</span>
                </td>
                <td className="td">
                  {d.completed}/{d.assigned}
                </td>
                <td className="td">{d.closes_at ? d.closes_at.replace("T", " ") : "—"}</td>
              </tr>
            ))}
            {drives.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={6}>
                  No drives yet. Create one from a company template.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
