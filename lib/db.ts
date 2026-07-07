import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS institutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  accent_color TEXT NOT NULL DEFAULT '#4f46e5',
  invite_code TEXT NOT NULL UNIQUE,
  leaderboard_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  role TEXT NOT NULL CHECK (role IN ('admin','student')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  roll_number TEXT,
  resume_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  name TEXT NOT NULL,
  department TEXT,
  grad_year INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Students invited (via CSV or manual add) before/after they create accounts.
CREATE TABLE IF NOT EXISTS invited_students (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  roll_number TEXT,
  user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (batch_id, email)
);

-- Actual batch membership for registered students.
CREATE TABLE IF NOT EXISTS batch_students (
  batch_id TEXT NOT NULL REFERENCES batches(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (batch_id, user_id)
);

CREATE TABLE IF NOT EXISTS drives (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  name TEXT NOT NULL,
  template_key TEXT NOT NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  config_json TEXT NOT NULL,           -- rounds, difficulty, questionCount
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','closed')),
  opens_at TEXT,
  closes_at TEXT,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  score_policy TEXT NOT NULL DEFAULT 'best' CHECK (score_policy IN ('best','latest')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS drive_batches (
  drive_id TEXT NOT NULL REFERENCES drives(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  PRIMARY KEY (drive_id, batch_id)
);

CREATE TABLE IF NOT EXISTS interviews (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  drive_id TEXT REFERENCES drives(id),   -- NULL for free practice
  user_id TEXT NOT NULL REFERENCES users(id),
  attempt INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','evaluating','evaluated')),
  config_json TEXT NOT NULL,             -- effective config used (company, role, rounds, difficulty, count)
  plan_json TEXT NOT NULL,               -- ordered category plan
  transcript_json TEXT NOT NULL DEFAULT '[]',
  evaluation_json TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

const g = globalThis as unknown as { __campusDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__campusDb) {
    const dir = path.join(process.cwd(), "data");
    mkdirSync(dir, { recursive: true });
    const conn = new DatabaseSync(path.join(dir, "app.db"));
    conn.exec("PRAGMA journal_mode = WAL;");
    conn.exec("PRAGMA foreign_keys = ON;");
    conn.exec(SCHEMA);
    g.__campusDb = conn;
  }
  return g.__campusDb;
}

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

export function inviteCode(): string {
  // Short, readable, unambiguous code for students to type.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += alphabet[crypto.randomInt(alphabet.length)];
  }
  return code;
}
