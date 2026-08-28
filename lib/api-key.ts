import { query } from "./db";
import { createId, createSecret, keyPrefix, sha256 } from "./crypto";

export interface ApiKeyContext {
  apiKeyId: string;
  userId: string;
}

interface ApiKeyRow {
  id: string;
  user_id: string;
}

export async function createApiKey(userId: string, name: string) {
  const key = createSecret("dj_live");
  const id = createId("key");
  await query(
    `
      INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash)
      VALUES ($1, $2, $3, $4, $5)
    `,
    [id, userId, name || "Default key", keyPrefix(key), sha256(key)],
  );
  return { id, key, prefix: keyPrefix(key) };
}

export async function validateApiKey(request: Request): Promise<ApiKeyContext | Response> {
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : null;
  if (!token) {
    return Response.json({ ok: false, error: "Missing DataJam API key" }, { status: 401 });
  }

  const result = await query<ApiKeyRow>(
    `
      SELECT id, user_id
      FROM api_keys
      WHERE key_hash = $1 AND revoked_at IS NULL
      LIMIT 1
    `,
    [sha256(token)],
  );
  const row = result.rows[0];
  if (!row) {
    return Response.json({ ok: false, error: "Invalid DataJam API key" }, { status: 401 });
  }

  await query("UPDATE api_keys SET last_used_at = now() WHERE id = $1", [row.id]);
  return { apiKeyId: row.id, userId: row.user_id };
}

export async function ensureDefaultApiKey(userId: string) {
  const existing = await query<{ id: string }>(
    "SELECT id FROM api_keys WHERE user_id = $1 AND revoked_at IS NULL LIMIT 1",
    [userId],
  );
  if (existing.rows.length > 0) {
    return null;
  }
  return createApiKey(userId, "Default key");
}

export async function listApiKeys(userId: string) {
  const result = await query<{
    id: string;
    name: string;
    key_prefix: string;
    created_at: Date;
    revoked_at: Date | null;
    last_used_at: Date | null;
  }>(
    `
      SELECT id, name, key_prefix, created_at, revoked_at, last_used_at
      FROM api_keys
      WHERE user_id = $1
      ORDER BY created_at DESC
    `,
    [userId],
  );
  return result.rows;
}
