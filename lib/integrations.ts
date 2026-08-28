import { createId } from "./crypto";
import { query } from "./db";

export interface IntegrationItem {
  id: string;
  source: string;
  label: string;
  description: string;
  status: "connected" | "error" | "not_configured";
  lastSyncAt: string | null;
  lastError: string | null;
  recordCount: number;
}

const CATALOG: Record<string, { label: string; description: string }> = {
  sdk_events: {
    label: "SDK event tracking",
    description: "Browser and server events ingested via the DataJam SDK.",
  },
  stripe: {
    label: "Stripe",
    description: "Revenue, customers, and subscriptions synced from Stripe.",
  },
};

export async function refreshIntegrations(workspaceId: string) {
  const sources = ["sdk_events", "stripe"] as const;
  for (const source of sources) {
    await upsertIntegrationStatus(workspaceId, source);
  }
}

async function upsertIntegrationStatus(workspaceId: string, source: "sdk_events" | "stripe") {
  let status: IntegrationItem["status"] = "not_configured";
  let lastSyncAt: Date | null = null;
  let lastError: string | null = null;
  let recordCount = 0;

  if (source === "sdk_events") {
    const events = await query<{ count: string; last_at: Date | null }>(
      `
        SELECT COUNT(*)::text AS count, MAX(occurred_at) AS last_at
        FROM tracking_events
        WHERE user_id = $1
      `,
      [workspaceId],
    );
    recordCount = Number(events.rows[0]?.count ?? 0);
    lastSyncAt = events.rows[0]?.last_at ?? null;
    status = recordCount > 0 ? "connected" : "not_configured";
  } else {
    const sync = await query<{ status: string; completed_at: Date | null; error: string | null }>(
      `
        SELECT status, completed_at, error
        FROM sync_runs
        WHERE user_id = $1 AND source = 'stripe'
        ORDER BY started_at DESC
        LIMIT 1
      `,
      [workspaceId],
    );
    const records = await query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM normalized_records
        WHERE user_id = $1 AND source = 'stripe'
      `,
      [workspaceId],
    );
    recordCount = Number(records.rows[0]?.count ?? 0);
    const row = sync.rows[0];
    if (row?.status === "failed") {
      status = "error";
      lastError = row.error;
      lastSyncAt = row.completed_at;
    } else if (recordCount > 0 || row?.status === "completed") {
      status = "connected";
      lastSyncAt = row?.completed_at ?? null;
    }
  }

  const existing = await query<{ id: string }>(
    "SELECT id FROM integrations WHERE workspace_id = $1 AND source = $2 LIMIT 1",
    [workspaceId, source],
  );

  if (existing.rows[0]) {
    await query(
      `
        UPDATE integrations
        SET status = $3,
            last_sync_at = $4,
            last_error = $5,
            record_count = $6,
            updated_at = now()
        WHERE workspace_id = $1 AND source = $2
      `,
      [workspaceId, source, status, lastSyncAt, lastError, recordCount],
    );
    return existing.rows[0].id;
  }

  const id = createId("int");
  await query(
    `
      INSERT INTO integrations (id, workspace_id, source, status, last_sync_at, last_error, record_count)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
    [id, workspaceId, source, status, lastSyncAt, lastError, recordCount],
  );
  return id;
}

export async function listIntegrations(workspaceId: string): Promise<IntegrationItem[]> {
  await refreshIntegrations(workspaceId);
  const result = await query<{
    id: string;
    source: string;
    status: string;
    last_sync_at: Date | null;
    last_error: string | null;
    record_count: number;
  }>(
    `
      SELECT id, source, status, last_sync_at, last_error, record_count
      FROM integrations
      WHERE workspace_id = $1
      ORDER BY source ASC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => {
    const meta = CATALOG[row.source] ?? { label: row.source, description: "" };
    return {
      id: row.id,
      source: row.source,
      label: meta.label,
      description: meta.description,
      status: row.status as IntegrationItem["status"],
      lastSyncAt: row.last_sync_at?.toISOString() ?? null,
      lastError: row.last_error,
      recordCount: row.record_count,
    };
  });
}

export async function getIntegrationSummary(workspaceId: string) {
  const items = await listIntegrations(workspaceId);
  return {
    total: items.length,
    connected: items.filter((item) => item.status === "connected").length,
    errors: items.filter((item) => item.status === "error").length,
    notConfigured: items.filter((item) => item.status === "not_configured").length,
  };
}
