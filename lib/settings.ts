import { query } from "./db";

export interface WorkspaceSettings {
  workspaceId: string;
  displayName: string | null;
  timezone: string;
  retentionDays: number;
  maskPii: boolean;
  notifyEmail: string | null;
  updatedAt: string;
}

export async function getWorkspaceSettings(workspaceId: string): Promise<WorkspaceSettings> {
  const owner = await query<{ email: string; name: string | null }>(
    "SELECT email, name FROM users WHERE id = $1 LIMIT 1",
    [workspaceId],
  );
  const row = owner.rows[0];

  const existing = await query<{
    display_name: string | null;
    timezone: string;
    retention_days: number;
    mask_pii: boolean;
    notify_email: string | null;
    updated_at: Date;
  }>(
    "SELECT display_name, timezone, retention_days, mask_pii, notify_email, updated_at FROM workspace_settings WHERE workspace_id = $1",
    [workspaceId],
  );

  if (!existing.rows[0]) {
    await query(
      `
        INSERT INTO workspace_settings (workspace_id, display_name, notify_email)
        VALUES ($1, $2, $3)
        ON CONFLICT (workspace_id) DO NOTHING
      `,
      [workspaceId, row?.name ?? null, row?.email ?? null],
    );
    return {
      workspaceId,
      displayName: row?.name ?? null,
      timezone: "UTC",
      retentionDays: 365,
      maskPii: false,
      notifyEmail: row?.email ?? null,
      updatedAt: new Date().toISOString(),
    };
  }

  const settings = existing.rows[0];
  return {
    workspaceId,
    displayName: settings.display_name,
    timezone: settings.timezone,
    retentionDays: settings.retention_days,
    maskPii: settings.mask_pii,
    notifyEmail: settings.notify_email,
    updatedAt: settings.updated_at.toISOString(),
  };
}

export async function updateWorkspaceSettings(input: {
  workspaceId: string;
  displayName?: string;
  timezone?: string;
  retentionDays?: number;
  maskPii?: boolean;
  notifyEmail?: string;
}) {
  await getWorkspaceSettings(input.workspaceId);
  await query(
    `
      UPDATE workspace_settings
      SET display_name = COALESCE($2, display_name),
          timezone = COALESCE($3, timezone),
          retention_days = COALESCE($4, retention_days),
          mask_pii = COALESCE($5, mask_pii),
          notify_email = COALESCE($6, notify_email),
          updated_at = now()
      WHERE workspace_id = $1
    `,
    [
      input.workspaceId,
      input.displayName ?? null,
      input.timezone ?? null,
      input.retentionDays ?? null,
      input.maskPii ?? null,
      input.notifyEmail ?? null,
    ],
  );
}
