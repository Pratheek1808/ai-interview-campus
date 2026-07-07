import { db } from "./db";
import type { Evaluation } from "./anthropic";

export interface EvaluatedRow {
  id: string;
  drive_id: string | null;
  user_id: string;
  attempt: number;
  completed_at: string;
  score: number;
  readiness: string;
  weaknesses: string[];
  drive_name: string | null;
  company: string | null;
  score_policy: string;
  student_name: string;
  roll_number: string | null;
}

/** All evaluated drive interviews (practice excluded) for an institution. */
export function evaluatedInterviews(institutionId: string): EvaluatedRow[] {
  const rows = db().prepare(
    `SELECT i.id, i.drive_id, i.user_id, i.attempt, i.completed_at, i.evaluation_json,
            d.name AS drive_name, d.company, d.score_policy,
            u.name AS student_name, u.roll_number
     FROM interviews i
     JOIN drives d ON d.id = i.drive_id
     JOIN users u ON u.id = i.user_id
     WHERE i.institution_id = ? AND i.status = 'evaluated' AND i.drive_id IS NOT NULL
     ORDER BY i.completed_at ASC`
  ).all(institutionId) as unknown as (Omit<EvaluatedRow, "score" | "readiness" | "weaknesses"> & {
    evaluation_json: string;
  })[];

  return rows.map((r) => {
    const ev = JSON.parse(r.evaluation_json) as Evaluation;
    return {
      ...r,
      score: ev.overallScore,
      readiness: ev.readiness,
      weaknesses: ev.weaknesses ?? [],
    };
  });
}

/**
 * One "counted" attempt per (student, drive), respecting the drive's
 * score policy (best vs latest). This is what all cohort analytics use.
 */
export function countedAttempts(rows: EvaluatedRow[]): EvaluatedRow[] {
  const byKey = new Map<string, EvaluatedRow>();
  for (const r of rows) {
    const key = `${r.user_id}:${r.drive_id}`;
    const current = byKey.get(key);
    if (!current) {
      byKey.set(key, r);
    } else if (r.score_policy === "best") {
      if (r.score > current.score) byKey.set(key, r);
    } else {
      // latest — rows are ordered by completed_at ASC
      byKey.set(key, r);
    }
  }
  return [...byKey.values()];
}

export interface ReadinessSummary {
  ready: number;
  borderline: number;
  needsWork: number;
  avgScore: number | null;
  total: number;
}

export function summarize(rows: EvaluatedRow[]): ReadinessSummary {
  const total = rows.length;
  const avg = total ? Math.round(rows.reduce((s, r) => s + r.score, 0) / total) : null;
  return {
    ready: rows.filter((r) => r.readiness === "ready").length,
    borderline: rows.filter((r) => r.readiness === "borderline").length,
    needsWork: rows.filter((r) => r.readiness === "needs-work").length,
    avgScore: avg,
    total,
  };
}

export function topWeaknesses(rows: EvaluatedRow[], limit = 10): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const w of r.weaknesses) {
      const label = w.trim().toLowerCase();
      if (!label) continue;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Students of a batch (registered members). */
export function batchMemberIds(batchId: string): string[] {
  const rows = db().prepare("SELECT user_id FROM batch_students WHERE batch_id = ?").all(batchId) as unknown as {
    user_id: string;
  }[];
  return rows.map((r) => r.user_id);
}

/** Number of (student, drive) pairs a batch has been assigned. */
export function assignedPairs(institutionId: string): Map<string, Set<string>> {
  // user_id -> set of drive_ids assigned via any of their batches (active/closed drives only)
  const rows = db().prepare(
    `SELECT DISTINCT bs.user_id, db.drive_id
     FROM drive_batches db
     JOIN batch_students bs ON bs.batch_id = db.batch_id
     JOIN drives d ON d.id = db.drive_id
     WHERE d.institution_id = ? AND d.status != 'draft'`
  ).all(institutionId) as unknown as { user_id: string; drive_id: string }[];
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!map.has(r.user_id)) map.set(r.user_id, new Set());
    map.get(r.user_id)!.add(r.drive_id);
  }
  return map;
}

export function csvEscape(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
}
