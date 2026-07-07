import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, newId } from "./db";

const SESSION_COOKIE = "sid";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  institution_id: string;
  role: "admin" | "student";
  name: string;
  email: string;
  roll_number: string | null;
  resume_json: string | null;
}

export interface Institution {
  id: string;
  name: string;
  logo_url: string | null;
  accent_color: string;
  invite_code: string;
  leaderboard_enabled: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export async function createSession(userId: string): Promise<void> {
  const id = newId() + newId();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  db().prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(
    id, userId, expires.toISOString()
  );
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid) db().prepare("DELETE FROM sessions WHERE id = ?").run(sid);
  jar.delete(SESSION_COOKIE);
}

export async function getUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (!sid) return null;
  const row = db().prepare(
    `SELECT u.id, u.institution_id, u.role, u.name, u.email, u.roll_number, u.resume_json
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > datetime('now')`
  ).get(sid) as unknown as SessionUser | undefined;
  return row ?? null;
}

export async function requireUser(role?: "admin" | "student"): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (role && user.role !== role) {
    redirect(user.role === "admin" ? "/admin" : "/student");
  }
  return user;
}

export function getInstitution(institutionId: string): Institution {
  return db().prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as unknown as Institution;
}
