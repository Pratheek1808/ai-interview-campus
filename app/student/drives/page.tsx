import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function MyDrivesPage() {
  const user = await requireUser("student");
  const conn = db();

  // Show unread reminders, then mark them read.
  const notes = conn.prepare(
    "SELECT message, created_at FROM notifications WHERE user_id = ? AND read = 0 ORDER BY created_at DESC"
  ).all(user.id) as unknown as { message: string; created_at: string }[];
  if (notes.length) {
    conn.prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(user.id);
  }

  const drives = conn.prepare(
    `SELECT DISTINCT d.id, d.name, d.company, d.role, d.status, d.opens_at, d.closes_at, d.max_attempts
     FROM drives d
     JOIN drive_batches db ON db.drive_id = d.id
     JOIN batch_students bs ON bs.batch_id = db.batch_id
     WHERE bs.user_id = ? AND d.status != 'draft'
     ORDER BY d.created_at DESC`
  ).all(user.id) as unknown as {
    id: string; name: string; company: string; role: string; status: string;
    opens_at: string | null; closes_at: string | null; max_attempts: number;
  }[];

  const interviews = conn.prepare(
    "SELECT drive_id, status FROM interviews WHERE user_id = ? AND drive_id IS NOT NULL"
  ).all(user.id) as unknown as { drive_id: string; status: string }[];

  const now = new Date();
  const nowLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Drives</h1>

      {notes.length > 0 && (
        <div className="card border-blue-200 bg-blue-50">
          <h2 className="text-sm font-semibold text-blue-900">Reminders</h2>
          <ul className="mt-1 space-y-1 text-sm text-blue-900">
            {notes.map((n, i) => (
              <li key={i}>{n.message}</li>
            ))}
          </ul>
        </div>
      )}

      {drives.length === 0 && (
        <div className="card">
          <p className="text-sm text-slate-600">
            No drives assigned yet. Your placement cell will assign company-targeted mock drives
            to your batch. Meanwhile, try{" "}
            <Link href="/student/practice" className="font-medium underline">
              free practice
            </Link>
            .
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {drives.map((d) => {
          const mine = interviews.filter((i) => i.drive_id === d.id);
          const attempts = mine.filter((i) => i.status !== "in_progress").length;
          const inProgress = mine.some((i) => i.status === "in_progress");
          const overdue = d.closes_at ? d.closes_at < nowLocal : false;
          const closed = d.status === "closed" || overdue;
          const attemptsLeft = d.max_attempts - attempts;

          let status: string;
          let badge: string;
          if (inProgress) {
            status = "In progress";
            badge = "bg-amber-100 text-amber-800";
          } else if (attempts > 0) {
            status = "Completed";
            badge = "bg-green-100 text-green-800";
          } else {
            status = "Not started";
            badge = "bg-slate-100 text-slate-600";
          }

          return (
            <div key={d.id} className="card card-hover flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{d.name}</h2>
                  <p className="text-sm text-slate-500">
                    {d.company} · {d.role}
                  </p>
                </div>
                <span className={`badge ${badge}`}>{status}</span>
              </div>
              <p className="text-sm text-slate-500">
                Deadline: {d.closes_at ? d.closes_at.replace("T", " ") : "none"}
                {overdue && <span className="ml-2 font-semibold text-red-600">Overdue</span>}
              </p>
              <p className="text-xs text-slate-400">
                {attempts}/{d.max_attempts} attempts used
              </p>
              <div className="mt-auto">
                {inProgress ? (
                  <Link href={`/student/interview/${d.id}`} className="btn">
                    Resume interview
                  </Link>
                ) : closed ? (
                  <span className="text-sm text-slate-400">Drive closed</span>
                ) : attemptsLeft > 0 ? (
                  <Link href={`/student/interview/${d.id}`} className="btn">
                    {attempts > 0 ? "Retake" : "Start interview"}
                  </Link>
                ) : (
                  <span className="text-sm text-slate-400">No attempts left</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
