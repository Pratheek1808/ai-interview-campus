import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { evaluatedInterviews, countedAttempts, summarize, batchMemberIds, toCsv } from "@/lib/analytics";

export async function GET() {
  const user = await getUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const counted = countedAttempts(evaluatedInterviews(user.institution_id));

  const batches = db().prepare(
    "SELECT id, name, department, grad_year FROM batches WHERE institution_id = ? ORDER BY name"
  ).all(user.institution_id) as unknown as {
    id: string; name: string; department: string | null; grad_year: number | null;
  }[];

  const rows = batches.map((b) => {
    const members = new Set(batchMemberIds(b.id));
    const s = summarize(counted.filter((r) => members.has(r.user_id)));
    return [
      b.name,
      b.department ?? "",
      b.grad_year ?? "",
      members.size,
      s.total,
      s.avgScore ?? "",
      s.ready,
      s.borderline,
      s.needsWork,
    ];
  });

  const csv = toCsv(
    ["Batch", "Department", "Grad Year", "Students", "Counted Attempts", "Avg Score", "Ready", "Borderline", "Needs Work"],
    rows
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="batch-summary.csv"`,
    },
  });
}
