import { query } from "../../../../lib/db";
import { validateApiKey } from "../../../../lib/api-key";

interface CheckpointRow {
  resource: string;
  last_cursor: string | null;
  last_created: string | null;
  last_updated: string | null;
  updated_at: Date;
}

export async function GET(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }

  const resource = new URL(request.url).searchParams.get("resource");
  if (!resource) {
    return Response.json({ ok: false, error: "resource is required" }, { status: 400 });
  }

  const result = await query<CheckpointRow>(
    "SELECT * FROM checkpoints WHERE user_id = $1 AND resource = $2",
    [context.userId, resource],
  );
  const row = result.rows[0];
  return Response.json({
    checkpoint: row
      ? {
          resource: row.resource,
          lastCursor: row.last_cursor,
          lastCreated: row.last_created === null ? null : Number(row.last_created),
          lastUpdated: row.last_updated === null ? null : Number(row.last_updated),
          updatedAt: row.updated_at.toISOString(),
        }
      : null,
  });
}

export async function PUT(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }

  const body = (await request.json()) as {
    resource?: string;
    lastCursor?: string | null;
    lastCreated?: number | null;
    lastUpdated?: number | null;
  };
  if (!body.resource) {
    return Response.json({ ok: false, error: "resource is required" }, { status: 400 });
  }

  await query(
    `
      INSERT INTO checkpoints (user_id, resource, last_cursor, last_created, last_updated, updated_at)
      VALUES ($1, $2, $3, $4, $5, now())
      ON CONFLICT (user_id, resource) DO UPDATE
      SET last_cursor = EXCLUDED.last_cursor,
          last_created = COALESCE(EXCLUDED.last_created, checkpoints.last_created),
          last_updated = COALESCE(EXCLUDED.last_updated, checkpoints.last_updated),
          updated_at = now()
    `,
    [
      context.userId,
      body.resource,
      body.lastCursor ?? null,
      body.lastCreated ?? null,
      body.lastUpdated ?? null,
    ],
  );

  return Response.json({ ok: true });
}
