import { cookies } from "next/headers";
import { query } from "./db";
import { createId, createSecret, sha256 } from "./crypto";

export const SESSION_COOKIE = "datajam_session";

export interface UserSession {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

interface SessionRow {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
}

export async function getCurrentUser(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  return getUserForSessionToken(token);
}

export async function getUserForSessionToken(token: string): Promise<UserSession | null> {
  const result = await query<SessionRow>(
    `
      SELECT users.id, users.email, users.name, users.avatar_url
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = $1 AND sessions.expires_at > now()
    `,
    [sha256(token)],
  );
  const user = result.rows[0];
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatar_url,
  };
}

export async function createSession(userId: string) {
  const token = createSecret("djs");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [sha256(token), userId, expiresAt],
  );
  return { token, expiresAt };
}

export async function deleteSession(token: string) {
  await query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
}

export async function upsertGoogleUser(input: {
  googleSub: string;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
}) {
  const existing = await query<{ id: string }>(
    "SELECT id FROM users WHERE google_sub = $1 OR email = $2 LIMIT 1",
    [input.googleSub, input.email],
  );
  const id = existing.rows[0]?.id ?? createId("usr");
  await query(
    `
      INSERT INTO users (id, google_sub, email, name, avatar_url)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (id) DO UPDATE
      SET google_sub = EXCLUDED.google_sub,
          email = EXCLUDED.email,
          name = EXCLUDED.name,
          avatar_url = EXCLUDED.avatar_url,
          updated_at = now()
    `,
    [id, input.googleSub, input.email, input.name ?? null, input.avatarUrl ?? null],
  );
  return id;
}

export function setSessionCookie(
  response: { cookies: { set: (name: string, value: string, options: Record<string, unknown>) => void } },
  token: string,
  expiresAt: Date,
) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}
