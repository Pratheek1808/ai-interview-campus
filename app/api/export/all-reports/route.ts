import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { evaluatedInterviews, toCsv } from "@/lib/analytics";

/** Bulk-export every evaluated drive attempt for the placement season. */
export async function GET() {
  const user = await getUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const all = evaluatedInterviews(user.institution_id);
  const csv = toCsv(
    ["Student", "Roll No", "Drive", "Company", "Attempt", "Score", "Readiness", "Weaknesses", "Completed At"],
    all.map((r) => [
      r.student_name,
      r.roll_number ?? "",
      r.drive_name ?? "",
      r.company ?? "",
      r.attempt,
      r.score,
      r.readiness,
      r.weaknesses.join("; "),
      r.completed_at,
    ])
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="all-reports.csv"`,
    },
  });
}
