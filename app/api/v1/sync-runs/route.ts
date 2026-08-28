import { createId } from "../../../../lib/crypto";
import { query } from "../../../../lib/db";
import { validateApiKey } from "../../../../lib/api-key";

export async function POST(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }

  const body = (await request.json()) as { source?: string; mode?: string };
  const runId = createId("run");
  await query(
    `
      INSERT INTO sync_runs (id, user_id, api_key_id, source, mode)
      VALUES ($1, $2, $3, $4, $5)
    `,
    [runId, context.userId, context.apiKeyId, body.source ?? "stripe", body.mode ?? "incremental"],
  );

  return Response.json({ runId });
}

export async function PATCH(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }

  const body = (await request.json()) as {
    runId?: string;
    status?: "completed" | "failed";
    error?: string;
  };
  if (!body.runId || !body.status) {
    return Response.json({ ok: false, error: "runId and status are required" }, { status: 400 });
  }

  await query(
    `
      UPDATE sync_runs
      SET status = $1, error = $2, completed_at = now()
      WHERE id = $3 AND user_id = $4
    `,
    [body.status, body.error ?? null, body.runId, context.userId],
  );

  return Response.json({ ok: true });
}
