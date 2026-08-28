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
    isDeleted?: boolean;
    data?: unknown;
    rawObjectStripeId?: string;
  };
  if (!body.source || !body.resource || !body.stripeId || body.data === undefined || !body.rawObjectStripeId) {
    return Response.json({ ok: false, error: "Invalid normalized record payload" }, { status: 400 });
  }

  await query(
    `
      INSERT INTO normalized_records (
        user_id, api_key_id, source, resource, external_id,
        object_created, object_updated, is_deleted, data, raw_object_external_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
      ON CONFLICT (user_id, source, resource, external_id) DO UPDATE
      SET object_created = EXCLUDED.object_created,
          object_updated = EXCLUDED.object_updated,
          is_deleted = EXCLUDED.is_deleted,
          data = EXCLUDED.data,
          raw_object_external_id = EXCLUDED.raw_object_external_id,
          updated_at = now()
    `,
    [
      context.userId,
      context.apiKeyId,
      body.source,
      body.resource,
      body.stripeId,
      body.objectCreated ?? null,
      body.objectUpdated ?? null,
      body.isDeleted ?? false,
      JSON.stringify(body.data),
      body.rawObjectStripeId,
    ],
  );

  return Response.json({ ok: true });
}
