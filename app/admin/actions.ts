"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, newId, inviteCode } from "@/lib/db";
import { requireUser, hashPassword } from "@/lib/auth";
import { getTemplate, type DriveConfig } from "@/lib/templates";

// ---------- Batches (Phase 2) ----------

export async function createBatch(formData: FormData) {
  const admin = await requireUser("admin");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  db().prepare(
    "INSERT INTO batches (id, institution_id, name, department, grad_year) VALUES (?, ?, ?, ?, ?)"
  ).run(
    newId(),
    admin.institution_id,
    name,
    String(formData.get("department") ?? "") || null,
    Number(formData.get("gradYear")) || null
  );
  revalidatePath("/admin/batches");
}

export async function addStudentManually(batchId: string, formData: FormData) {
  const admin = await requireUser("admin");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!name || !email) return;
  await importStudentRows(admin.institution_id, batchId, [
    { name, email, roll: String(formData.get("roll") ?? "").trim() },
  ]);
  revalidatePath(`/admin/batches/${batchId}`);
}

export interface CsvRow {
  name: string;
  email: string;
  roll: string;
}

async function importStudentRows(institutionId: string, batchId: string, rows: CsvRow[]) {
  const conn = db();
  const batch = conn.prepare(
    "SELECT id FROM batches WHERE id = ? AND institution_id = ?"
  ).get(batchId, institutionId);
  if (!batch) throw new Error("Batch not found");

  for (const row of rows) {
    const email = row.email.trim().toLowerCase();
    if (!email || !row.name.trim()) continue;
    conn.prepare(
      `INSERT INTO invited_students (id, institution_id, batch_id, name, email, roll_number)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (batch_id, email) DO UPDATE SET name = excluded.name, roll_number = excluded.roll_number`
    ).run(newId(), institutionId, batchId, row.name.trim(), email, row.roll.trim() || null);

    // If the student already has an account, link + enroll immediately.
    const user = conn.prepare(
      "SELECT id FROM users WHERE email = ? AND institution_id = ? AND role = 'student'"
    ).get(email, institutionId) as unknown as { id: string } | undefined;
    if (user) {
      conn.prepare(
        "UPDATE invited_students SET user_id = ? WHERE batch_id = ? AND email = ?"
      ).run(user.id, batchId, email);
      conn.prepare(
        "INSERT OR IGNORE INTO batch_students (batch_id, user_id) VALUES (?, ?)"
      ).run(batchId, user.id);
    }
  }
}

export async function importStudentsCsv(batchId: string, rows: CsvRow[]) {
  const admin = await requireUser("admin");
  await importStudentRows(admin.institution_id, batchId, rows);
  revalidatePath(`/admin/batches/${batchId}`);
  return { imported: rows.length };
}

// ---------- Drives (Phase 3) ----------

export async function createDrive(formData: FormData) {
  const admin = await requireUser("admin");
  const templateKey = String(formData.get("template") ?? "custom");
  const template = getTemplate(templateKey);

  const rounds = formData.getAll("rounds").map(String);
  const config: DriveConfig = {
    company: String(formData.get("company") ?? template.company).trim() || template.company,
    role: String(formData.get("role") ?? template.defaults.role).trim() || template.defaults.role,
    rounds: rounds.length ? rounds : template.defaults.rounds,
    difficulty: (String(formData.get("difficulty")) as DriveConfig["difficulty"]) || template.defaults.difficulty,
    questionCount: Math.min(15, Math.max(3, Number(formData.get("questionCount")) || template.defaults.questionCount)),
  };

  const id = newId();
  db().prepare(
    `INSERT INTO drives (id, institution_id, name, template_key, company, role, config_json,
       opens_at, closes_at, max_attempts, score_policy)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    admin.institution_id,
    String(formData.get("name") ?? "").trim() || `${config.company} — ${config.role}`,
    templateKey,
    config.company,
    config.role,
    JSON.stringify(config),
    String(formData.get("opensAt") ?? "") || null,
    String(formData.get("closesAt") ?? "") || null,
    Math.min(10, Math.max(1, Number(formData.get("maxAttempts")) || 1)),
    String(formData.get("scorePolicy")) === "latest" ? "latest" : "best"
  );

  // Bulk-assign to selected batches in the same step.
  for (const batchId of formData.getAll("batches").map(String)) {
    db().prepare("INSERT OR IGNORE INTO drive_batches (drive_id, batch_id) VALUES (?, ?)").run(id, batchId);
  }
  revalidatePath("/admin/drives");
  redirect(`/admin/drives/${id}`);
}

export async function setDriveStatus(driveId: string, status: "draft" | "active" | "closed") {
  const admin = await requireUser("admin");
  db().prepare(
    "UPDATE drives SET status = ? WHERE id = ? AND institution_id = ?"
  ).run(status, driveId, admin.institution_id);
  revalidatePath(`/admin/drives/${driveId}`);
  revalidatePath("/admin/drives");
}

export async function assignBatches(driveId: string, formData: FormData) {
  const admin = await requireUser("admin");
  const conn = db();
  const drive = conn.prepare(
    "SELECT id FROM drives WHERE id = ? AND institution_id = ?"
  ).get(driveId, admin.institution_id);
  if (!drive) return;
  conn.prepare("DELETE FROM drive_batches WHERE drive_id = ?").run(driveId);
  for (const batchId of formData.getAll("batches").map(String)) {
    conn.prepare("INSERT OR IGNORE INTO drive_batches (drive_id, batch_id) VALUES (?, ?)").run(driveId, batchId);
  }
  revalidatePath(`/admin/drives/${driveId}`);
}

/** In-app nudge for students with the drive still pending (Phase 6). */
export async function nudgePendingStudents(driveId: string) {
  const admin = await requireUser("admin");
  const conn = db();
  const drive = conn.prepare(
    "SELECT id, name, closes_at FROM drives WHERE id = ? AND institution_id = ?"
  ).get(driveId, admin.institution_id) as unknown as
    | { id: string; name: string; closes_at: string | null }
    | undefined;
  if (!drive) return;

  const pending = conn.prepare(
    `SELECT DISTINCT bs.user_id FROM drive_batches db
     JOIN batch_students bs ON bs.batch_id = db.batch_id
     WHERE db.drive_id = ?
       AND bs.user_id NOT IN (
         SELECT user_id FROM interviews WHERE drive_id = ? AND status != 'in_progress'
       )`
  ).all(driveId, driveId) as unknown as { user_id: string }[];

  const deadline = drive.closes_at ? ` Deadline: ${drive.closes_at}.` : "";
  for (const row of pending) {
    conn.prepare(
      "INSERT INTO notifications (id, user_id, message) VALUES (?, ?, ?)"
    ).run(newId(), row.user_id, `Reminder from your placement cell: complete the "${drive.name}" mock drive.${deadline}`);
  }
  revalidatePath(`/admin/drives/${driveId}`);
}

// ---------- Settings (Phases 1 & 6) ----------

export async function updateInstitution(formData: FormData) {
  const admin = await requireUser("admin");
  db().prepare(
    "UPDATE institutions SET name = ?, logo_url = ?, accent_color = ?, leaderboard_enabled = ? WHERE id = ?"
  ).run(
    String(formData.get("name") ?? "").trim() || "Institution",
    String(formData.get("logoUrl") ?? "").trim() || null,
    String(formData.get("accentColor") ?? "#4f46e5"),
    formData.get("leaderboard") ? 1 : 0,
    admin.institution_id
  );
  revalidatePath("/admin", "layout");
}

export async function regenerateInviteCode() {
  const admin = await requireUser("admin");
  db().prepare("UPDATE institutions SET invite_code = ? WHERE id = ?").run(inviteCode(), admin.institution_id);
  revalidatePath("/admin/settings");
}

export async function addCoAdmin(formData: FormData) {
  const admin = await requireUser("admin");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!name || !email || password.length < 6) return;
  const exists = db().prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) return;
  db().prepare(
    "INSERT INTO users (id, institution_id, role, name, email, password_hash) VALUES (?, ?, 'admin', ?, ?, ?)"
  ).run(newId(), admin.institution_id, name, email, hashPassword(password));
  revalidatePath("/admin/settings");
}
