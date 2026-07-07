import { NextRequest, NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { code, name, email, roll, password } = await req.json();
  if (!code || !name || !email || !password) {
    return NextResponse.json({ error: "All fields are required" }, { status: 400 });
  }
  if (String(password).length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
  }
  const conn = db();
  const inst = conn.prepare(
    "SELECT id FROM institutions WHERE invite_code = ?"
  ).get(String(code).trim().toUpperCase()) as unknown as { id: string } | undefined;
  if (!inst) {
    return NextResponse.json({ error: "Invalid invite code" }, { status: 404 });
  }
  const emailNorm = String(email).toLowerCase();
  const existing = conn.prepare("SELECT id FROM users WHERE email = ?").get(emailNorm);
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const userId = newId();
  conn.prepare(
    "INSERT INTO users (id, institution_id, role, name, email, password_hash, roll_number) VALUES (?, ?, 'student', ?, ?, ?, ?)"
  ).run(userId, inst.id, String(name), emailNorm, hashPassword(String(password)), roll ? String(roll) : null);

  // If the placement cell pre-invited this email (CSV or manual add), link
  // the account and land the student in the right batch(es) automatically.
  const invites = conn.prepare(
    "SELECT id, batch_id FROM invited_students WHERE institution_id = ? AND lower(email) = ? AND user_id IS NULL"
  ).all(inst.id, emailNorm) as unknown as { id: string; batch_id: string }[];
  for (const invite of invites) {
    conn.prepare("UPDATE invited_students SET user_id = ? WHERE id = ?").run(userId, invite.id);
    conn.prepare(
      "INSERT OR IGNORE INTO batch_students (batch_id, user_id) VALUES (?, ?)"
    ).run(invite.batch_id, userId);
  }

  await createSession(userId);
  return NextResponse.json({ redirect: "/student" });
}
