import { createActionFromInsight } from "./actions";
import { createId } from "./crypto";
import { query } from "./db";
import { createNotification } from "./notifications";
import { ensureDefaultAutomations } from "./playbooks";

export interface AutomationListItem {
  id: string;
  name: string;
  triggerType: string;
  status: string;
  playbookId: string | null;
  lastRunAt: string | null;
  runCount: number;
  createdAt: string;
}

export interface AutomationRunItem {
  id: string;
  automationId: string;
  automationName: string;
  triggerType: string;
  status: string;
  message: string | null;
  actionId: string | null;
  insightId: string | null;
  customerId: string | null;
  createdAt: string;
}

interface AutomationRow {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  action_config: Record<string, unknown>;
  guardrails: { cooldownHours?: number; maxPerDay?: number };
  status: string;
}

export async function listAutomations(workspaceId: string): Promise<AutomationListItem[]> {
  await ensureDefaultAutomations(workspaceId);
  const result = await query<{
    id: string;
    name: string;
    trigger_type: string;
    status: string;
    playbook_id: string | null;
    last_run_at: Date | null;
    created_at: Date;
    run_count: string;
  }>(
    `
      SELECT
        a.id,
        a.name,
        a.trigger_type,
        a.status,
        a.playbook_id,
        a.last_run_at,
        a.created_at,
        COUNT(r.id)::text AS run_count
      FROM automations a
      LEFT JOIN automation_runs r ON r.automation_id = a.id
      WHERE a.workspace_id = $1
      GROUP BY a.id
      ORDER BY a.created_at DESC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    triggerType: row.trigger_type,
    status: row.status,
    playbookId: row.playbook_id,
    lastRunAt: row.last_run_at?.toISOString() ?? null,
    runCount: Number(row.run_count),
    createdAt: row.created_at.toISOString(),
  }));
}

export async function listAutomationRuns(workspaceId: string, limit = 20): Promise<AutomationRunItem[]> {
  const result = await query<{
    id: string;
    automation_id: string;
    automation_name: string;
    trigger_type: string;
    status: string;
    message: string | null;
    action_id: string | null;
    insight_id: string | null;
    customer_id: string | null;
    created_at: Date;
  }>(
    `
      SELECT
        r.id,
        r.automation_id,
        a.name AS automation_name,
        r.trigger_type,
        r.status,
        r.message,
        r.action_id,
        r.insight_id,
        r.customer_id,
        r.created_at
      FROM automation_runs r
      JOIN automations a ON a.id = r.automation_id
      WHERE r.workspace_id = $1
      ORDER BY r.created_at DESC
      LIMIT $2
    `,
    [workspaceId, limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    automationId: row.automation_id,
    automationName: row.automation_name,
    triggerType: row.trigger_type,
    status: row.status,
    message: row.message,
    actionId: row.action_id,
    insightId: row.insight_id,
    customerId: row.customer_id,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function setAutomationStatus(input: {
  workspaceId: string;
  automationId: string;
  status: "active" | "paused";
}) {
  await query(
    `
      UPDATE automations
      SET status = $3, updated_at = now()
      WHERE workspace_id = $1 AND id = $2
    `,
    [input.workspaceId, input.automationId, input.status],
  );
}

export async function processInsightAutomations(input: {
  workspaceId: string;
  ownerEmail: string;
  insightId: string;
  title: string;
  impact: string;
  status: string;
}) {
  if (input.status !== "needs_review") {
    return;
  }

  await ensureDefaultAutomations(input.workspaceId);
  const automations = await loadAutomations(input.workspaceId, "insight_needs_review");
  for (const automation of automations) {
    const minImpact = String(automation.trigger_config.minImpact ?? "medium");
    if (!impactMeetsThreshold(input.impact, minImpact)) {
      continue;
    }

    const triggerKey = `insight:${input.insightId}`;
    if (!(await canRunAutomation(input.workspaceId, automation, triggerKey))) {
      await recordRun({
        workspaceId: input.workspaceId,
        automation,
        triggerKey,
        status: "skipped",
        message: "Guardrail cooldown or daily limit reached",
        insightId: input.insightId,
      });
      continue;
    }

    let actionId: string | null = null;
    const actionType = String(automation.action_config.actionType ?? "notify");
    if (actionType === "create_action") {
      actionId = await createActionFromInsight({
        workspaceId: input.workspaceId,
        insightId: input.insightId,
        ownerEmail: input.ownerEmail,
      });
    }

    if (automation.action_config.notify !== false) {
      await createNotification({
        workspaceId: input.workspaceId,
        recipientEmail: input.ownerEmail,
        notificationType: "insight_review",
        title: `Insight needs review: ${input.title}`,
        body: `${input.impact} impact insight is ready for triage.`,
        linkPath: `/portal/insights/${input.insightId}`,
        metadata: { insightId: input.insightId, automationId: automation.id },
      });
    }

    await recordRun({
      workspaceId: input.workspaceId,
      automation,
      triggerKey,
      status: "succeeded",
      message: actionId ? "Created action and notification" : "Created notification",
      actionId,
      insightId: input.insightId,
    });
  }
}

export async function processCustomerRiskAutomations(input: {
  workspaceId: string;
  ownerEmail: string;
  customerId: string;
  displayName: string;
  previousRisk: string | null;
  currentRisk: string;
}) {
  if (input.currentRisk !== "high" || input.previousRisk === "high") {
    return;
  }

  await ensureDefaultAutomations(input.workspaceId);
  const automations = await loadAutomations(input.workspaceId, "customer_high_risk");
  for (const automation of automations) {
    const triggerKey = `customer:${input.customerId}:high_risk`;
    if (!(await canRunAutomation(input.workspaceId, automation, triggerKey))) {
      await recordRun({
        workspaceId: input.workspaceId,
        automation,
        triggerKey,
        status: "skipped",
        message: "Guardrail cooldown or daily limit reached",
        customerId: input.customerId,
      });
      continue;
    }

    let actionId: string | null = null;
    const actionType = String(automation.action_config.actionType ?? "notify");
    if (actionType === "create_customer_action") {
      actionId = await createCustomerAction({
        workspaceId: input.workspaceId,
        customerId: input.customerId,
        title: `Outreach: ${input.displayName}`,
        description: "Customer transitioned to high risk.",
        ownerEmail: input.ownerEmail,
      });
    }

    if (automation.action_config.notify !== false) {
      await createNotification({
        workspaceId: input.workspaceId,
        recipientEmail: input.ownerEmail,
        notificationType: "customer_risk",
        title: `High-risk customer: ${input.displayName}`,
        body: "A customer moved into high risk and may need outreach.",
        linkPath: `/portal/customers/${input.customerId}`,
        metadata: { customerId: input.customerId, automationId: automation.id },
      });
    }

    await recordRun({
      workspaceId: input.workspaceId,
      automation,
      triggerKey,
      status: "succeeded",
      message: actionId ? "Created customer action and notification" : "Created notification",
      actionId,
      customerId: input.customerId,
    });
  }
}

export async function processOverdueActionAutomations(input: {
  workspaceId: string;
  ownerEmail: string;
}) {
  await ensureDefaultAutomations(input.workspaceId);
  const overdue = await query<{
    id: string;
    title: string;
    owner_email: string | null;
  }>(
    `
      SELECT id, title, owner_email
      FROM actions
      WHERE workspace_id = $1
        AND status IN ('todo', 'in_progress', 'waiting')
        AND due_at < now()
      ORDER BY due_at ASC
      LIMIT 10
    `,
    [input.workspaceId],
  );

  const automations = await loadAutomations(input.workspaceId, "action_overdue");
  for (const action of overdue.rows) {
    for (const automation of automations) {
      const triggerKey = `action:${action.id}:overdue`;
      if (!(await canRunAutomation(input.workspaceId, automation, triggerKey))) {
        continue;
      }

      const recipient = action.owner_email ?? input.ownerEmail;
      await createNotification({
        workspaceId: input.workspaceId,
        recipientEmail: recipient,
        notificationType: "action_overdue",
        title: `Overdue action: ${action.title}`,
        body: "This action is past its due date.",
        linkPath: `/portal/actions/${action.id}`,
        metadata: { actionId: action.id, automationId: automation.id },
      });

      await recordRun({
        workspaceId: input.workspaceId,
        automation,
        triggerKey,
        status: "succeeded",
        message: "Sent overdue reminder",
        actionId: action.id,
      });
    }
  }
}

async function loadAutomations(workspaceId: string, triggerType: string): Promise<AutomationRow[]> {
  const result = await query<AutomationRow>(
    `
      SELECT id, name, trigger_type, trigger_config, action_config, guardrails, status
      FROM automations
      WHERE workspace_id = $1 AND trigger_type = $2 AND status = 'active'
      ORDER BY created_at ASC
    `,
    [workspaceId, triggerType],
  );
  return result.rows;
}

async function canRunAutomation(workspaceId: string, automation: AutomationRow, triggerKey: string) {
  const cooldownHours = automation.guardrails?.cooldownHours ?? 24;
  const maxPerDay = automation.guardrails?.maxPerDay ?? 10;

  const recentSame = await query<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM automation_runs
      WHERE workspace_id = $1
        AND automation_id = $2
        AND trigger_key = $3
        AND status = 'succeeded'
        AND created_at >= now() - ($4::text || ' hours')::interval
    `,
    [workspaceId, automation.id, triggerKey, String(cooldownHours)],
  );
  if (Number(recentSame.rows[0]?.count ?? 0) > 0) {
    return false;
  }

  const todayCount = await query<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM automation_runs
      WHERE workspace_id = $1
        AND automation_id = $2
        AND status = 'succeeded'
        AND created_at::date = CURRENT_DATE
    `,
    [workspaceId, automation.id],
  );
  return Number(todayCount.rows[0]?.count ?? 0) < maxPerDay;
}

async function recordRun(input: {
  workspaceId: string;
  automation: AutomationRow;
  triggerKey: string;
  status: string;
  message: string;
  actionId?: string | null;
  insightId?: string | null;
  customerId?: string | null;
}) {
  const id = createId("run");
  await query(
    `
      INSERT INTO automation_runs (
        id, workspace_id, automation_id, trigger_type, trigger_key, status,
        action_id, insight_id, customer_id, message
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `,
    [
      id,
      input.workspaceId,
      input.automation.id,
      input.automation.trigger_type,
      input.triggerKey,
      input.status,
      input.actionId ?? null,
      input.insightId ?? null,
      input.customerId ?? null,
      input.message,
    ],
  );
  await query(
    "UPDATE automations SET last_run_at = now(), updated_at = now() WHERE id = $1",
    [input.automation.id],
  );
}

async function createCustomerAction(input: {
  workspaceId: string;
  customerId: string;
  title: string;
  description: string;
  ownerEmail?: string;
}) {
  const id = createId("act");
  const dueAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  await query(
    `
      INSERT INTO actions (
        id, workspace_id, title, description, source, customer_id, owner_email, due_at, priority
      )
      VALUES ($1, $2, $3, $4, 'automation', $5, $6, $7, 'high')
    `,
    [id, input.workspaceId, input.title, input.description, input.customerId, input.ownerEmail ?? null, dueAt],
  );
  return id;
}

function impactMeetsThreshold(impact: string, minImpact: string) {
  const order = { low: 0, medium: 1, high: 2 };
  return (order[impact as keyof typeof order] ?? 0) >= (order[minImpact as keyof typeof order] ?? 1);
}

export async function getAutomationSummary(workspaceId: string) {
  await ensureDefaultAutomations(workspaceId);
  const result = await query<{
    active_count: string;
    runs_today: string;
    skipped_today: string;
  }>(
    `
      SELECT
        COUNT(*) FILTER (WHERE status = 'active')::text AS active_count,
        (
          SELECT COUNT(*)::text
          FROM automation_runs
          WHERE workspace_id = $1 AND status = 'succeeded' AND created_at::date = CURRENT_DATE
        ) AS runs_today,
        (
          SELECT COUNT(*)::text
          FROM automation_runs
          WHERE workspace_id = $1 AND status = 'skipped' AND created_at::date = CURRENT_DATE
        ) AS skipped_today
      FROM automations
      WHERE workspace_id = $1
    `,
    [workspaceId],
  );
  const row = result.rows[0];
  return {
    active: Number(row?.active_count ?? 0),
    runsToday: Number(row?.runs_today ?? 0),
    skippedToday: Number(row?.skipped_today ?? 0),
  };
}
