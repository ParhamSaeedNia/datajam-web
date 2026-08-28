import { getActionQueueSummary, listActions } from "./actions";
import { getAutomationSummary, listAutomationRuns, processOverdueActionAutomations } from "./automations";
import { getDataHealthOverview } from "./data-health";
import { query } from "./db";
import { getIntegrationSummary } from "./integrations";
import { listInsights } from "./insights";
import { getUnreadNotificationCount } from "./notifications";
import { refreshAllSegmentCounts } from "./segments";
import { recomputeAllCustomerStates } from "./state-engine";

export interface CommandCenterOverview {
  activeCustomers: number;
  highRiskCustomers: number;
  identifiedCustomers: number;
  totalCustomers: number;
  dormantCustomers: number;
  needsReviewInsights: number;
  unreadNotifications: number;
  automationSummary: { active: number; runsToday: number; skippedToday: number };
  dataHealthScore: number;
  integrationSummary: { connected: number; errors: number; notConfigured: number };
  actionQueue: { open: number; overdue: number; dueToday: number };
  topInsight: {
    id: string;
    title: string;
    affectedCount: number;
    description: string | null;
    impact: string;
  } | null;
  riskByStage: Array<{ stage: string; count: number }>;
  recentStateChanges: Array<{
    customerId: string;
    displayName: string;
    fromState: string | null;
    toState: string;
    riskLevel: string | null;
    occurredAt: string;
  }>;
  openActions: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    dueAt: string | null;
  }>;
  recentAutomationRuns: Array<{
    id: string;
    automationName: string;
    status: string;
    message: string | null;
    createdAt: string;
  }>;
}

export async function getCommandCenterOverview(
  workspaceId: string,
  ownerEmail?: string,
): Promise<CommandCenterOverview> {
  await recomputeAllCustomerStates(workspaceId);
  await refreshAllSegmentCounts(workspaceId);

  const totals = await query<{
    total: string;
    active: string;
    high_risk: string;
    identified: string;
    dormant: string;
  }>(
    `
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (
          WHERE c.last_seen_at >= now() - interval '7 days'
        )::text AS active,
        COUNT(*) FILTER (
          WHERE cs.risk_level = 'high'
        )::text AS high_risk,
        COUNT(*) FILTER (
          WHERE c.external_id IS NOT NULL
        )::text AS identified,
        COUNT(*) FILTER (
          WHERE cs.journey_stage = 'dormant'
        )::text AS dormant
      FROM customers c
      LEFT JOIN customer_states cs ON cs.customer_id = c.id
      WHERE c.workspace_id = $1
    `,
    [workspaceId],
  );

  const row = totals.rows[0];
  const riskByStage = await query<{ stage: string; count: string }>(
    `
      SELECT COALESCE(cs.journey_stage, 'discovered') AS stage, COUNT(*)::text AS count
      FROM customers c
      LEFT JOIN customer_states cs ON cs.customer_id = c.id
      WHERE c.workspace_id = $1
      GROUP BY 1
      ORDER BY COUNT(*) DESC
    `,
    [workspaceId],
  );

  const recentChanges = await query<{
    customer_id: string;
    display_name: string;
    from_state: string | null;
    to_state: string;
    risk_level: string | null;
    occurred_at: Date;
  }>(
    `
      SELECT
        h.customer_id,
        COALESCE(c.name, c.external_id, LEFT(c.primary_anonymous_id, 12), c.id) AS display_name,
        h.from_state,
        h.to_state,
        h.risk_level,
        h.occurred_at
      FROM customer_state_history h
      JOIN customers c ON c.id = h.customer_id
      WHERE h.workspace_id = $1
      ORDER BY h.occurred_at DESC
      LIMIT 8
    `,
    [workspaceId],
  );

  const highRisk = Number(row?.high_risk ?? 0);
  const insights = await listInsights(workspaceId);
  const needsReviewInsights = insights.filter((item) => item.status === "needs_review").length;
  const topInsight =
    insights.find((item) => item.status === "needs_review" && item.impact === "high") ??
    insights.find((item) => item.status === "needs_review") ??
    null;
  const actionQueue = await getActionQueueSummary(workspaceId);
  const actions = (await listActions(workspaceId))
    .filter((action) => ["todo", "in_progress", "waiting"].includes(action.status))
    .slice(0, 5);

  if (ownerEmail) {
    await processOverdueActionAutomations({ workspaceId, ownerEmail });
  }
  const automationSummary = await getAutomationSummary(workspaceId);
  const recentAutomationRuns = (await listAutomationRuns(workspaceId, 5)).map((run) => ({
    id: run.id,
    automationName: run.automationName,
    status: run.status,
    message: run.message,
    createdAt: run.createdAt,
  }));
  const unreadNotifications = ownerEmail
    ? await getUnreadNotificationCount(workspaceId, ownerEmail)
    : 0;
  const dataHealth = await getDataHealthOverview(workspaceId);
  const integrationSummary = await getIntegrationSummary(workspaceId);

  return {
    activeCustomers: Number(row?.active ?? 0),
    highRiskCustomers: highRisk,
    identifiedCustomers: Number(row?.identified ?? 0),
    totalCustomers: Number(row?.total ?? 0),
    dormantCustomers: Number(row?.dormant ?? 0),
    needsReviewInsights,
    unreadNotifications,
    automationSummary,
    dataHealthScore: dataHealth.score,
    integrationSummary,
    actionQueue,
    topInsight: topInsight
      ? {
          id: topInsight.id,
          title: topInsight.title,
          affectedCount: topInsight.affectedCount,
          description: topInsight.description,
          impact: topInsight.impact,
        }
      : null,
    riskByStage: riskByStage.rows.map((item) => ({
      stage: item.stage,
      count: Number(item.count),
    })),
    recentStateChanges: recentChanges.rows.map((item) => ({
      customerId: item.customer_id,
      displayName: item.display_name,
      fromState: item.from_state,
      toState: item.to_state,
      riskLevel: item.risk_level,
      occurredAt: item.occurred_at.toISOString(),
    })),
    openActions: actions.map((action) => ({
      id: action.id,
      title: action.title,
      priority: action.priority,
      status: action.status,
      dueAt: action.dueAt,
    })),
    recentAutomationRuns,
  };
}
