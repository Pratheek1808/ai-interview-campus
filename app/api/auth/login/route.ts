import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, createSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  }
  const user = db().prepare(
    "SELECT id, role, password_hash FROM users WHERE email = ?"
  ).get(String(email).toLowerCase()) as unknown as
    | { id: string; role: string; password_hash: string }
    | undefined;

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  await createSession(user.id);
  return NextResponse.json({ redirect: user.role === "admin" ? "/admin" : "/student" });
}
