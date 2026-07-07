import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { evaluateTranscript } from "@/lib/anthropic";
import { getInterview, interviewState } from "@/lib/interview";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const { interviewId } = await req.json();
  const row = getInterview(String(interviewId), user.id);
  if (!row) return NextResponse.json({ error: "Interview not found" }, { status: 404 });
  if (row.status === "evaluated") return NextResponse.json({ reportId: row.id });
  if (row.status === "evaluating") {
    return NextResponse.json({ error: "Evaluation already running, retry shortly" }, { status: 409 });
  }

  const { config, transcript } = interviewState(row);
  const answered = transcript.filter((t) => t.answer !== null);
  if (answered.length === 0) {
    return NextResponse.json({ error: "Answer at least one question before finishing" }, { status: 400 });
  }

  const conn = db();
  conn.prepare("UPDATE interviews SET status = 'evaluating' WHERE id = ?").run(row.id);
  try {
    const evaluation = await evaluateTranscript({ config, transcript: answered });
    conn.prepare(
      "UPDATE interviews SET status = 'evaluated', evaluation_json = ?, completed_at = datetime('now') WHERE id = ?"
    ).run(JSON.stringify(evaluation), row.id);
    return NextResponse.json({ reportId: row.id });
  } catch (err) {
    conn.prepare("UPDATE interviews SET status = 'in_progress' WHERE id = ?").run(row.id);
    console.error("Evaluation failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Evaluation failed, try again" },
      { status: 500 }
    );
  }
}
