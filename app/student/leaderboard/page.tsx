import { requireUser, getInstitution } from "@/lib/auth";
import { db } from "@/lib/db";
import { evaluatedInterviews, countedAttempts } from "@/lib/analytics";

export default async function LeaderboardPage() {
  const user = await requireUser("student");
  const inst = getInstitution(user.institution_id);

  if (!inst.leaderboard_enabled) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <h1 className="text-xl font-bold">Leaderboard</h1>
        <p className="mt-2 text-sm text-slate-600">
          The leaderboard is disabled by your placement cell.
        </p>
      </div>
    );
  }

  const myBatches = db().prepare(
    `SELECT b.id, b.name FROM batches b JOIN batch_students bs ON bs.batch_id = b.id WHERE bs.user_id = ?`
  ).all(user.id) as unknown as { id: string; name: string }[];

  const counted = countedAttempts(evaluatedInterviews(user.institution_id));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Leaderboard</h1>
      {myBatches.length === 0 && (
        <p className="text-sm text-slate-600">You are not in a batch yet.</p>
      )}
      {myBatches.map((batch) => {
        const memberIds = new Set(
          (db().prepare("SELECT user_id FROM batch_students WHERE batch_id = ?").all(batch.id) as unknown as {
            user_id: string;
          }[]).map((r) => r.user_id)
        );
        const perStudent = new Map<string, { name: string; scores: number[] }>();
        for (const row of counted) {
          if (!memberIds.has(row.user_id)) continue;
          if (!perStudent.has(row.user_id)) perStudent.set(row.user_id, { name: row.student_name, scores: [] });
          perStudent.get(row.user_id)!.scores.push(row.score);
        }
        const ranking = [...perStudent.entries()]
          .map(([id, s]) => ({
            id,
            name: s.name,
            avg: Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length),
            drives: s.scores.length,
          }))
          .sort((a, b) => b.avg - a.avg)
          .slice(0, 25);

        return (
          <div key={batch.id} className="card p-0">
            <h2 className="px-4 py-3 font-semibold">{batch.name}</h2>
            <table className="w-full border-t border-slate-200">
              <thead>
                <tr>
                  <th className="th">#</th>
                  <th className="th">Student</th>
                  <th className="th">Avg score</th>
                  <th className="th">Drives completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ranking.map((r, i) => (
                  <tr key={r.id} className={r.id === user.id ? "bg-indigo-50 font-medium" : ""}>
                    <td className="td">{i + 1}</td>
                    <td className="td">
                      {r.name}
                      {r.id === user.id && " (you)"}
                    </td>
                    <td className="td">{r.avg}</td>
                    <td className="td">{r.drives}</td>
                  </tr>
                ))}
                {ranking.length === 0 && (
                  <tr>
                    <td className="td text-slate-500" colSpan={4}>
                      No completed drives in this batch yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
