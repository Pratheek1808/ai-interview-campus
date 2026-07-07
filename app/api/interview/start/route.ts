import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db, newId } from "@/lib/db";
import { buildQuestionPlan, type DriveConfig, type Difficulty } from "@/lib/templates";
import { generateQuestion, type ParsedResume, type TranscriptEntry } from "@/lib/anthropic";
import { interviewState, nowLocal, type InterviewRow } from "@/lib/interview";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const body = await req.json();
  const conn = db();

  const resume = user.resume_json ? (JSON.parse(user.resume_json) as ParsedResume) : null;
  if (!resume) {
    return NextResponse.json({ error: "Upload your resume first" }, { status: 400 });
  }

  let driveId: string | null = null;
  let config: DriveConfig;
  let attempt = 1;

  if (body.driveId) {
    driveId = String(body.driveId);
    const drive = conn.prepare(
      `SELECT d.* FROM drives d
       JOIN drive_batches db ON db.drive_id = d.id
       JOIN batch_students bs ON bs.batch_id = db.batch_id
       WHERE d.id = ? AND bs.user_id = ?`
    ).get(driveId, user.id) as unknown as {
      id: string; status: string; config_json: string; opens_at: string | null;
      closes_at: string | null; max_attempts: number;
    } | undefined;
    if (!drive) return NextResponse.json({ error: "Drive not found or not assigned to you" }, { status: 404 });

    // Resume an in-progress session regardless of window state.
    const existing = conn.prepare(
      "SELECT * FROM interviews WHERE drive_id = ? AND user_id = ? AND status = 'in_progress'"
    ).get(driveId, user.id) as unknown as InterviewRow | undefined;
    if (existing) return NextResponse.json(resumePayload(existing));

    if (drive.status !== "active") {
      return NextResponse.json({ error: "This drive is not open" }, { status: 403 });
    }
    const now = nowLocal();
    if (drive.opens_at && now < drive.opens_at) {
      return NextResponse.json({ error: `This drive opens at ${drive.opens_at.replace("T", " ")}` }, { status: 403 });
    }
    if (drive.closes_at && now > drive.closes_at) {
      return NextResponse.json({ error: "The deadline for this drive has passed" }, { status: 403 });
    }
    const attempts = (conn.prepare(
      "SELECT COUNT(*) AS n FROM interviews WHERE drive_id = ? AND user_id = ? AND status != 'in_progress'"
    ).get(driveId, user.id) as unknown as { n: number }).n;
    if (attempts >= drive.max_attempts) {
      return NextResponse.json({ error: "You have used all your attempts for this drive" }, { status: 403 });
    }
    attempt = attempts + 1;
    config = JSON.parse(drive.config_json) as DriveConfig;
  } else if (body.practice) {
    // Free practice mode (Phase 6) — unassigned, no attempt limit.
    const p = body.practice as Partial<DriveConfig>;
    config = {
      company: String(p.company ?? "General").slice(0, 60) || "General",
      role: String(p.role ?? "Software Engineer").slice(0, 60) || "Software Engineer",
      rounds: Array.isArray(p.rounds) && p.rounds.length ? p.rounds.map(String) : ["role-technical", "behavioral"],
      difficulty: (["easy", "medium", "hard"].includes(String(p.difficulty)) ? p.difficulty : "medium") as Difficulty,
      // Upper bound for the adaptive interview; the model may end earlier.
      questionCount: Math.min(15, Math.max(3, Number(p.questionCount) || 8)),
    };
    const existing = conn.prepare(
      "SELECT * FROM interviews WHERE drive_id IS NULL AND user_id = ? AND status = 'in_progress'"
    ).get(user.id) as unknown as InterviewRow | undefined;
    if (existing) return NextResponse.json(resumePayload(existing));
  } else {
    return NextResponse.json({ error: "driveId or practice config required" }, { status: 400 });
  }

  const plan = buildQuestionPlan(config);
  let question: string;
  try {
    question = await generateQuestion({ config, resume, history: [], category: plan[0], followUp: false });
  } catch (err) {
    console.error("Question generation failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate question" },
      { status: 500 }
    );
  }

  const transcript: TranscriptEntry[] = [{ question, answer: null, category: plan[0] }];
  const id = newId();
  conn.prepare(
    `INSERT INTO interviews (id, institution_id, drive_id, user_id, attempt, config_json, plan_json, transcript_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, user.institution_id, driveId, user.id, attempt, JSON.stringify(config), JSON.stringify(plan), JSON.stringify(transcript));

  return NextResponse.json({
    interviewId: id,
    question,
    category: plan[0],
    index: 0,
    total: plan.length,
    answered: [],
  });
}

function resumePayload(row: InterviewRow) {
  const { plan, transcript } = interviewState(row);
  const last = transcript[transcript.length - 1];
  const pending = last && last.answer === null ? last : null;
  return {
    interviewId: row.id,
    question: pending?.question ?? null,
    category: pending?.category ?? null,
    index: pending ? transcript.length - 1 : transcript.length,
    total: plan.length,
    answered: transcript.filter((t) => t.answer !== null),
    resumed: true,
  };
}
