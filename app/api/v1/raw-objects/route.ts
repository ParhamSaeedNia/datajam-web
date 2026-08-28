import { query } from "../../../../lib/db";
import { validateApiKey } from "../../../../lib/api-key";

export async function POST(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }

  const body = (await request.json()) as {
    source?: string;
    resource?: string;
    stripeId?: string;
    objectCreated?: number | null;
    objectUpdated?: number | null;
    payload?: unknown;
  };
  if (!body.source || !body.resource || !body.stripeId || body.payload === undefined) {
    return Response.json({ ok: false, error: "Invalid raw object payload" }, { status: 400 });
  }

  const result = await query<{ changed: boolean }>(
    `
      WITH upsert AS (
        INSERT INTO raw_objects (
          user_id, api_key_id, source, resource, external_id,
          object_created, object_updated, payload
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
        ON CONFLICT (user_id, source, resource, external_id) DO UPDATE
        SET object_created = EXCLUDED.object_created,
            object_updated = EXCLUDED.object_updated,
            payload = EXCLUDED.payload,
            updated_at = now()
        WHERE raw_objects.payload IS DISTINCT FROM EXCLUDED.payload
        RETURNING 1
      )
      SELECT EXISTS(SELECT 1 FROM upsert) AS changed
    `,
    [
      context.userId,
      context.apiKeyId,
      body.source,
      body.resource,
      body.stripeId,
      body.objectCreated ?? null,
      body.objectUpdated ?? null,
      JSON.stringify(body.payload),
    ],
  );

  return Response.json({ changed: Boolean(result.rows[0]?.changed) });
}
