import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Full institution data export (JSON) for records / offboarding. */
export async function GET() {
  const user = await getUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const conn = db();
  const instId = user.institution_id;

  const data = {
    institution: conn.prepare("SELECT id, name, logo_url, accent_color, created_at FROM institutions WHERE id = ?").get(instId),
    users: conn.prepare("SELECT id, role, name, email, roll_number, created_at FROM users WHERE institution_id = ?").all(instId),
    batches: conn.prepare("SELECT * FROM batches WHERE institution_id = ?").all(instId),
    batch_students: conn.prepare(
      "SELECT bs.* FROM batch_students bs JOIN batches b ON b.id = bs.batch_id WHERE b.institution_id = ?"
    ).all(instId),
    invited_students: conn.prepare("SELECT * FROM invited_students WHERE institution_id = ?").all(instId),
    drives: conn.prepare("SELECT * FROM drives WHERE institution_id = ?").all(instId),
    drive_batches: conn.prepare(
      "SELECT db.* FROM drive_batches db JOIN drives d ON d.id = db.drive_id WHERE d.institution_id = ?"
    ).all(instId),
    interviews: conn.prepare(
      "SELECT id, drive_id, user_id, attempt, status, config_json, transcript_json, evaluation_json, started_at, completed_at FROM interviews WHERE institution_id = ?"
    ).all(instId),
  };

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="institution-export.json"`,
    },
  });
}
