import { NextRequest, NextResponse } from "next/server";
import { db, newId, inviteCode } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { institution, name, email, password } = await req.json();
  if (!institution || !name || !email || !password) {
    return NextResponse.json({ error: "All fields are required" }, { status: 400 });
  }
  if (String(password).length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
  }
  const conn = db();
  const existing = conn.prepare("SELECT id FROM users WHERE email = ?").get(String(email).toLowerCase());
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const instId = newId();
  const userId = newId();
  conn.prepare(
    "INSERT INTO institutions (id, name, invite_code) VALUES (?, ?, ?)"
  ).run(instId, String(institution), inviteCode());
  conn.prepare(
    "INSERT INTO users (id, institution_id, role, name, email, password_hash) VALUES (?, ?, 'admin', ?, ?, ?)"
  ).run(userId, instId, String(name), String(email).toLowerCase(), hashPassword(String(password)));

  await createSession(userId);
  return NextResponse.json({ redirect: "/admin" });
}
