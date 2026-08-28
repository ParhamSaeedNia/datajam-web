import { createId } from "./crypto";
import { query } from "./db";

export interface PlaybookListItem {
  id: string;
  name: string;
  description: string | null;
  triggerType: string;
  status: string;
  isSystem: boolean;
  installed: boolean;
}

export async function listPlaybooks(workspaceId: string): Promise<PlaybookListItem[]> {
  const result = await query<{
    id: string;
    name: string;
    description: string | null;
    trigger_type: string;
    status: string;
    is_system: boolean;
    installed: boolean;
  }>(
    `
      SELECT
        p.id,
        p.name,
        p.description,
        p.trigger_type,
        p.status,
        p.is_system,
        EXISTS (
          SELECT 1 FROM automations a
          WHERE a.workspace_id = $1 AND a.playbook_id = p.id
        ) AS installed
      FROM playbooks p
      WHERE p.workspace_id IS NULL OR p.workspace_id = $1
      ORDER BY p.is_system DESC, p.name ASC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    triggerType: row.trigger_type,
    status: row.status,
    isSystem: row.is_system,
    installed: row.installed,
  }));
}

export async function installPlaybook(input: { workspaceId: string; playbookId: string }) {
  const playbook = await query<{
    id: string;
    name: string;
    trigger_type: string;
    trigger_config: Record<string, unknown>;
    action_template: Record<string, unknown>;
  }>(
    `
      SELECT id, name, trigger_type, trigger_config, action_template
      FROM playbooks
      WHERE id = $1 AND (workspace_id IS NULL OR workspace_id = $2)
      LIMIT 1
    `,
    [input.playbookId, input.workspaceId],
  );
  const row = playbook.rows[0];
  if (!row) {
    throw new Error("Playbook not found");
  }

  const existing = await query<{ id: string }>(
    "SELECT id FROM automations WHERE workspace_id = $1 AND playbook_id = $2 LIMIT 1",
    [input.workspaceId, row.id],
  );
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const id = createId("aut");
  await query(
    `
      INSERT INTO automations (
        id, workspace_id, playbook_id, name, trigger_type, trigger_config, action_config, status
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, 'active')
    `,
    [
      id,
      input.workspaceId,
      row.id,
      row.name,
      row.trigger_type,
      JSON.stringify(row.trigger_config ?? {}),
      JSON.stringify(row.action_template ?? {}),
    ],
  );
  return id;
}

export async function ensureDefaultAutomations(workspaceId: string) {
  const count = await query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM automations WHERE workspace_id = $1",
    [workspaceId],
  );
  if (Number(count.rows[0]?.count ?? 0) > 0) {
    return;
  }

  const playbooks = await query<{ id: string }>(
    "SELECT id FROM playbooks WHERE workspace_id IS NULL AND is_system = true",
  );
  for (const playbook of playbooks.rows) {
    await installPlaybook({ workspaceId, playbookId: playbook.id });
  }
}
