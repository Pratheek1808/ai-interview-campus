import { db } from "./db";
import type { DriveConfig } from "./templates";
import type { TranscriptEntry } from "./anthropic";

export interface InterviewRow {
  id: string;
  institution_id: string;
  drive_id: string | null;
  user_id: string;
  attempt: number;
  status: "in_progress" | "evaluating" | "evaluated";
  config_json: string;
  plan_json: string;
  transcript_json: string;
  evaluation_json: string | null;
  started_at: string;
  completed_at: string | null;
}

export function getInterview(id: string, userId: string): InterviewRow | null {
  const row = db().prepare(
    "SELECT * FROM interviews WHERE id = ? AND user_id = ?"
  ).get(id, userId) as unknown as InterviewRow | undefined;
  return row ?? null;
}

export function interviewState(row: InterviewRow) {
  const config = JSON.parse(row.config_json) as DriveConfig;
  const plan = JSON.parse(row.plan_json) as string[];
  const transcript = JSON.parse(row.transcript_json) as TranscriptEntry[];
  return { config, plan, transcript, total: plan.length };
}

/** Local-time "YYYY-MM-DDTHH:mm" matching what datetime-local inputs store. */
export function nowLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
