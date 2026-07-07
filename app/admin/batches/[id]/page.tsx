import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addStudentManually } from "../../actions";
import CsvImport from "./csv-import";

export default async function BatchDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await requireUser("admin");
  const conn = db();

  const batch = conn.prepare(
    "SELECT * FROM batches WHERE id = ? AND institution_id = ?"
  ).get(id, admin.institution_id) as unknown as
    | { id: string; name: string; department: string | null; grad_year: number | null }
    | undefined;
  if (!batch) notFound();

  // Roster = invited students plus any registered members added other ways.
  const roster = conn.prepare(
    `SELECT inv.name, inv.email, inv.roll_number, inv.user_id,
            (SELECT COUNT(*) FROM interviews i WHERE i.user_id = inv.user_id AND i.status != 'in_progress') AS attempts
     FROM invited_students inv WHERE inv.batch_id = ?
     UNION
     SELECT u.name, u.email, u.roll_number, u.id AS user_id,
            (SELECT COUNT(*) FROM interviews i WHERE i.user_id = u.id AND i.status != 'in_progress') AS attempts
     FROM batch_students bs JOIN users u ON u.id = bs.user_id
     WHERE bs.batch_id = ? AND u.email NOT IN (SELECT email FROM invited_students WHERE batch_id = ?)
     ORDER BY name`
  ).all(id, id, id) as unknown as {
    name: string; email: string; roll_number: string | null; user_id: string | null; attempts: number;
  }[];

  const addAction = addStudentManually.bind(null, id);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/batches" className="text-sm text-slate-500 hover:underline">
          ← Batches
        </Link>
        <h1 className="text-2xl font-bold">{batch.name}</h1>
        <p className="text-sm text-slate-500">
          {batch.department ?? "—"} · Class of {batch.grad_year ?? "—"}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CsvImport batchId={id} />

        <div className="card">
          <h2 className="font-semibold">Add a single student</h2>
          <form action={addAction} className="mt-3 space-y-3">
            <input name="name" required placeholder="Name" className="input" />
            <input name="email" required type="email" placeholder="Email" className="input" />
            <input name="roll" placeholder="Roll number" className="input" />
            <button className="btn">Add to batch</button>
          </form>
        </div>
      </div>

      <div className="card p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="font-semibold">Roster ({roster.length})</h2>
        </div>
        <table className="w-full border-t border-slate-200">
          <thead>
            <tr>
              <th className="th">Name</th>
              <th className="th">Email</th>
              <th className="th">Roll no.</th>
              <th className="th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {roster.map((s) => {
              const status = !s.user_id ? "Invited" : s.attempts > 0 ? "Active" : "Joined";
              const badge =
                status === "Active"
                  ? "bg-green-100 text-green-800"
                  : status === "Joined"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-slate-100 text-slate-600";
              return (
                <tr key={s.email} className="hover:bg-slate-50">
                  <td className="td font-medium">
                    {s.user_id ? (
                      <Link href={`/admin/students/${s.user_id}`} className="hover:underline">
                        {s.name}
                      </Link>
                    ) : (
                      s.name
                    )}
                  </td>
                  <td className="td">{s.email}</td>
                  <td className="td">{s.roll_number ?? "—"}</td>
                  <td className="td">
                    <span className={`badge ${badge}`}>{status}</span>
                  </td>
                </tr>
              );
            })}
            {roster.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={4}>
                  No students yet — import a CSV or add one manually.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
