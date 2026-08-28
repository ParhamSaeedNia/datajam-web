import { measureOutcomeAttribution } from "./attribution";
import { createId } from "./crypto";
import { query } from "./db";

export interface ActionListItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  source: string;
  ownerEmail: string | null;
  dueAt: string | null;
  insightId: string | null;
  customerId: string | null;
  createdAt: string;
}

export async function listActions(workspaceId: string): Promise<ActionListItem[]> {
  const result = await query<{
    id: string;
    title: string;
    status: string;
    priority: string;
    source: string;
    owner_email: string | null;
    due_at: Date | null;
    insight_id: string | null;
    customer_id: string | null;
    created_at: Date;
  }>(
    `
      SELECT id, title, status, priority, source, owner_email, due_at, insight_id, customer_id, created_at
      FROM actions
      WHERE workspace_id = $1
      ORDER BY
        CASE status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'waiting' THEN 2 ELSE 3 END,
        due_at NULLS LAST,
        created_at DESC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    source: row.source,
    ownerEmail: row.owner_email,
    dueAt: row.due_at?.toISOString() ?? null,
    insightId: row.insight_id,
    customerId: row.customer_id,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function getAction(workspaceId: string, actionId: string) {
  const result = await query<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority: string;
    source: string;
    insight_id: string | null;
    customer_id: string | null;
    owner_email: string | null;
    due_at: Date | null;
    resolution_code: string | null;
    resolution_note: string | null;
    created_at: Date;
    resolved_at: Date | null;
  }>(
    "SELECT * FROM actions WHERE workspace_id = $1 AND id = $2 LIMIT 1",
    [workspaceId, actionId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const outcome = await query<{
    id: string;
    result: string;
    attribution: string;
    baseline_metric: string | null;
    current_metric: string | null;
    learning_note: string | null;
  }>(
    "SELECT * FROM outcomes WHERE workspace_id = $1 AND action_id = $2 LIMIT 1",
    [workspaceId, actionId],
  );

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    source: row.source,
    insightId: row.insight_id,
    customerId: row.customer_id,
    ownerEmail: row.owner_email,
    dueAt: row.due_at?.toISOString() ?? null,
    resolutionCode: row.resolution_code,
    resolutionNote: row.resolution_note,
    createdAt: row.created_at.toISOString(),
    resolvedAt: row.resolved_at?.toISOString() ?? null,
    outcome: outcome.rows[0]
      ? {
          id: outcome.rows[0].id,
          result: outcome.rows[0].result,
          attribution: outcome.rows[0].attribution,
          baselineMetric:
            outcome.rows[0].baseline_metric === null ? null : Number(outcome.rows[0].baseline_metric),
          currentMetric:
            outcome.rows[0].current_metric === null ? null : Number(outcome.rows[0].current_metric),
          learningNote: outcome.rows[0].learning_note,
        }
      : null,
  };
}

export async function createActionFromInsight(input: {
  workspaceId: string;
  insightId: string;
  ownerEmail?: string;
}) {
  const insight = await query<{ title: string; description: string | null }>(
    "SELECT title, description FROM insights WHERE workspace_id = $1 AND id = $2",
    [input.workspaceId, input.insightId],
  );
  const row = insight.rows[0];
  if (!row) {
    throw new Error("Insight not found");
  }

  const id = createId("act");
  const dueAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  await query(
    `
      INSERT INTO actions (
        id, workspace_id, title, description, source, insight_id, owner_email, due_at, priority
      )
      VALUES ($1, $2, $3, $4, 'insight', $5, $6, $7, 'high')
    `,
    [id, input.workspaceId, `Action: ${row.title}`, row.description, input.insightId, input.ownerEmail ?? null, dueAt],
  );
  await query(
    "UPDATE insights SET status = 'actioned', updated_at = now() WHERE workspace_id = $1 AND id = $2",
    [input.workspaceId, input.insightId],
  );
  return id;
}

export async function updateActionStatus(input: {
  workspaceId: string;
  actionId: string;
  status: string;
}) {
  await query(
    `
      UPDATE actions
      SET status = $3,
          updated_at = now(),
          resolved_at = CASE WHEN $3 = 'resolved' THEN now() ELSE resolved_at END
      WHERE workspace_id = $1 AND id = $2
    `,
    [input.workspaceId, input.actionId, input.status],
  );
}

export async function resolveActionWithOutcome(input: {
  workspaceId: string;
  actionId: string;
  resolutionCode: string;
  resolutionNote: string;
  outcomeResult: "positive" | "neutral" | "negative" | "inconclusive";
  learningNote?: string;
}) {
  const action = await query<{
    insight_id: string | null;
    customer_id: string | null;
  }>(
    "SELECT insight_id, customer_id FROM actions WHERE workspace_id = $1 AND id = $2",
    [input.workspaceId, input.actionId],
  );
  const actionRow = action.rows[0];
  const attribution = await measureOutcomeAttribution({
    workspaceId: input.workspaceId,
    actionId: input.actionId,
    insightId: actionRow?.insight_id ?? null,
    customerId: actionRow?.customer_id ?? null,
  });

  await query(
    `
      UPDATE actions
      SET status = 'resolved',
          resolution_code = $3,
          resolution_note = $4,
          resolved_at = now(),
          updated_at = now()
      WHERE workspace_id = $1 AND id = $2
    `,
    [input.workspaceId, input.actionId, input.resolutionCode, input.resolutionNote],
  );

  const existing = await query<{ id: string }>(
    "SELECT id FROM outcomes WHERE workspace_id = $1 AND action_id = $2 LIMIT 1",
    [input.workspaceId, input.actionId],
  );

  const attributionLabel =
    attribution.attribution === "improved"
      ? "metric_improved"
      : attribution.attribution === "worsened"
        ? "metric_worsened"
        : attribution.attribution === "unchanged"
          ? "metric_unchanged"
          : "process_confirmed";

  if (existing.rows[0]) {
    await query(
      `
        UPDATE outcomes
        SET result = $2,
            learning_note = $3,
            measured_at = now(),
            attribution = $4,
            baseline_metric = $5,
            current_metric = $6
        WHERE id = $1
      `,
      [
        existing.rows[0].id,
        input.outcomeResult,
        input.learningNote ?? null,
        attributionLabel,
        attribution.baselineMetric,
        attribution.currentMetric,
      ],
    );
    return existing.rows[0].id;
  }

  const id = createId("out");
  await query(
    `
      INSERT INTO outcomes (
        id, workspace_id, action_id, result, attribution, baseline_metric, current_metric, learning_note, measured_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
    `,
    [
      id,
      input.workspaceId,
      input.actionId,
      input.outcomeResult,
      attributionLabel,
      attribution.baselineMetric,
      attribution.currentMetric,
      input.learningNote ?? null,
    ],
  );
  return id;
}

export async function getActionQueueSummary(workspaceId: string) {
  const result = await query<{
    open_count: string;
    overdue_count: string;
    due_today_count: string;
  }>(
    `
      SELECT
        COUNT(*) FILTER (WHERE status IN ('todo', 'in_progress', 'waiting'))::text AS open_count,
        COUNT(*) FILTER (
          WHERE status IN ('todo', 'in_progress', 'waiting') AND due_at < now()
        )::text AS overdue_count,
        COUNT(*) FILTER (
          WHERE status IN ('todo', 'in_progress', 'waiting')
            AND due_at::date = CURRENT_DATE
        )::text AS due_today_count
      FROM actions
      WHERE workspace_id = $1
    `,
    [workspaceId],
  );
  const row = result.rows[0];
  return {
    open: Number(row?.open_count ?? 0),
    overdue: Number(row?.overdue_count ?? 0),
    dueToday: Number(row?.due_today_count ?? 0),
  };
}
