import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDatabase } from "../../lib/sqlite";

export const SESSION_COOKIE = "common_goods_session";

export interface LocalUser {
  id: string;
  email: string;
  fullName: string;
}

function now() {
  return new Date().toISOString();
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export function createUser(email: string, password: string, fullName = ""):
  | { ok: true; user: LocalUser }
  | { ok: false; message: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (password.length < 8) {
    return { ok: false, message: "Password must be at least 8 characters." };
  }

  const database = getDatabase();
  const existing = database.prepare("select id from users where email = ?").get(normalizedEmail) as { id: string } | undefined;
  if (existing) return { ok: false, message: "An account with this email already exists." };

  const id = randomBytes(16).toString("hex");
  const salt = randomBytes(16).toString("hex");
  const timestamp = now();
  database.prepare(`
    insert into users (id, email, password_hash, password_salt, full_name, created_at, updated_at)
    values (?, ?, ?, ?, ?, ?, ?)
  `).run(id, normalizedEmail, hashPassword(password, salt), salt, fullName.trim(), timestamp, timestamp);

  return { ok: true, user: { id, email: normalizedEmail, fullName: fullName.trim() } };
}

export function verifyPassword(email: string, password: string):
  | { ok: true; user: LocalUser }
  | { ok: false; message: string } {
  const database = getDatabase();
  const normalizedEmail = email.trim().toLowerCase();
  const record = database.prepare(`
    select id, email, full_name, password_hash, password_salt
    from users where email = ?
  `).get(normalizedEmail) as {
    id: string;
    email: string;
    full_name: string;
    password_hash: string;
    password_salt: string;
  } | undefined;

  if (!record) return { ok: false, message: "Invalid email or password." };
  const supplied = Buffer.from(hashPassword(password, record.password_salt), "hex");
  const stored = Buffer.from(record.password_hash, "hex");
  if (supplied.length !== stored.length || !timingSafeEqual(supplied, stored)) {
    return { ok: false, message: "Invalid email or password." };
  }
  return { ok: true, user: { id: record.id, email: record.email, fullName: record.full_name } };
}

export async function createSession(userId: string): Promise<string> {
  const database = getDatabase();
  const sessionId = randomBytes(32).toString("base64url");
  const timestamp = now();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  database.prepare(`
    insert into sessions (id, user_id, expires_at, created_at)
    values (?, ?, ?, ?)
  `).run(sessionId, userId, expiresAt, timestamp);

  const store = await cookies();
  store.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return sessionId;
}

export async function getSession(): Promise<LocalUser | null> {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;

  const database = getDatabase();
  database.prepare("delete from sessions where expires_at <= ?").run(now());
  const record = database.prepare(`
    select users.id, users.email, users.full_name
    from sessions
    join users on users.id = sessions.user_id
    where sessions.id = ? and sessions.expires_at > ?
  `).get(sessionId, now()) as { id: string; email: string; full_name: string } | undefined;
  if (!record) return null;
  return { id: record.id, email: record.email, fullName: record.full_name };
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (sessionId) getDatabase().prepare("delete from sessions where id = ?").run(sessionId);
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
