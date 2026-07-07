import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { generateNextTurn, type ParsedResume } from "@/lib/anthropic";
import { getInterview, interviewState } from "@/lib/interview";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const { interviewId, answer } = await req.json();
  const row = getInterview(String(interviewId), user.id);
  if (!row || row.status !== "in_progress") {
    return NextResponse.json({ error: "Interview not found or already finished" }, { status: 404 });
  }

  const { config, plan, transcript, total } = interviewState(row);
  const pending = transcript[transcript.length - 1];
  if (!pending || pending.answer !== null) {
    return NextResponse.json({ error: "No pending question" }, { status: 400 });
  }
  pending.answer = String(answer ?? "").trim() || "(no answer)";

  const conn = db();
  const nextIndex = transcript.length;

  if (nextIndex >= total) {
    conn.prepare("UPDATE interviews SET transcript_json = ? WHERE id = ?").run(JSON.stringify(transcript), row.id);
    return NextResponse.json({ done: true, answered: transcript });
  }

  // Adaptive length: the interviewer decides when it has enough signal to
  // stop, once every round type has been sampled (floor), and never beyond
  // the plan (cap). Cross-questioning budget scales with interview length.
  const minQuestions = Math.min(total, config.rounds.length + 2);
  const maxFollowUps = Math.max(1, Math.round(total / (config.difficulty === "hard" ? 3 : 4)));
  const followUpsUsed = transcript.filter((t) => t.followUp).length;
  const allowFollowUp =
    followUpsUsed < maxFollowUps &&
    pending.answer !== "(no answer)" &&
    !pending.followUp; // never chain two cross-questions in a row
  const allowDone = nextIndex >= minQuestions;

  const resume = user.resume_json ? (JSON.parse(user.resume_json) as ParsedResume) : null;
  let question: string | null;
  let followUp: boolean;
  try {
    const turn = await generateNextTurn({
      config,
      resume,
      history: transcript,
      nextCategory: plan[nextIndex],
      allowFollowUp,
      allowDone,
    });
    question = turn.question;
    followUp = turn.followUp;
    if (turn.done || !question) {
      // The interviewer is satisfied — wrap up here.
      conn.prepare("UPDATE interviews SET transcript_json = ? WHERE id = ?").run(JSON.stringify(transcript), row.id);
      return NextResponse.json({ done: true, answered: transcript });
    }
  } catch (err) {
    // Persist the answer even if the next question fails, so resume works.
    conn.prepare("UPDATE interviews SET transcript_json = ? WHERE id = ?").run(JSON.stringify(transcript), row.id);
    console.error("Question generation failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate question" },
      { status: 500 }
    );
  }

  const category = followUp ? "follow-up" : plan[nextIndex];
  transcript.push({ question, answer: null, category, followUp: followUp || undefined });
  conn.prepare("UPDATE interviews SET transcript_json = ? WHERE id = ?").run(JSON.stringify(transcript), row.id);

  return NextResponse.json({
    question,
    category,
    index: nextIndex,
    total,
  });
}
