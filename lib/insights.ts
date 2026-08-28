import { createId } from "./crypto";
import { query } from "./db";
import { processInsightAutomations } from "./automations";

export interface InsightEvidence {
  type: string;
  label: string;
  value: string | number;
}

export interface InsightDriver {
  label: string;
  count: number;
  share: number;
}

export interface InsightListItem {
  id: string;
  title: string;
  description: string | null;
  insightType: string;
  status: string;
  impact: string;
  confidence: string;
  inferenceStrength: string;
  affectedCount: number;
  metricName: string | null;
  createdAt: string;
}

export async function generateInsights(workspaceId: string) {
  const stats = await query<{
    high_risk: string;
    dormant: string;
    total: string;
    active: string;
  }>(
    `
      SELECT
        COUNT(*) FILTER (WHERE cs.risk_level = 'high')::text AS high_risk,
        COUNT(*) FILTER (WHERE cs.journey_stage = 'dormant')::text AS dormant,
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE c.last_seen_at >= now() - interval '7 days')::text AS active
      FROM customers c
      LEFT JOIN customer_states cs ON cs.customer_id = c.id
      WHERE c.workspace_id = $1
    `,
    [workspaceId],
  );

  const row = stats.rows[0];
  const highRisk = Number(row?.high_risk ?? 0);
  const dormant = Number(row?.dormant ?? 0);
  const total = Number(row?.total ?? 0);
  const active = Number(row?.active ?? 0);

  if (highRisk > 0) {
    await upsertInsight({
      workspaceId,
      dedupeKey: "high_risk_customers",
      title: "High-risk customers need attention",
      description: "Customers became inactive after prior engagement and may churn.",
      insightType: "issue",
      impact: highRisk >= 5 ? "high" : "medium",
      confidence: "high",
      affectedCount: highRisk,
      metricName: "high_risk_customers",
      currentValue: highRisk,
      baselineValue: 0,
      drivers: [{ label: "Inactive 7+ days", count: highRisk, share: total ? highRisk / total : 0 }],
      evidence: [
        { type: "metric", label: "High-risk count", value: highRisk },
        { type: "rule", label: "State rule", value: "rule_at_risk" },
      ],
    });
  }

  if (dormant > 0) {
    await upsertInsight({
      workspaceId,
      dedupeKey: "dormant_customers",
      title: "Dormant customers are accumulating",
      description: "No meaningful activity for 14+ days across a growing cohort.",
      insightType: "trend",
      impact: dormant >= 3 ? "medium" : "low",
      confidence: "medium",
      affectedCount: dormant,
      metricName: "dormant_customers",
      currentValue: dormant,
      baselineValue: 0,
      drivers: [{ label: "Dormant stage", count: dormant, share: total ? dormant / total : 0 }],
      evidence: [
        { type: "metric", label: "Dormant count", value: dormant },
        { type: "state", label: "Journey stage", value: "dormant" },
      ],
    });
  }

  if (total > 0 && active / total < 0.5 && total >= 3) {
    await upsertInsight({
      workspaceId,
      dedupeKey: "low_activation_rate",
      title: "Activation rate is below 50%",
      description: "Less than half of tracked customers were active in the last 7 days.",
      insightType: "anomaly",
      impact: "medium",
      confidence: "medium",
      affectedCount: total - active,
      metricName: "activation_rate",
      currentValue: total ? active / total : 0,
      baselineValue: 0.5,
      drivers: [{ label: "Inactive in 7d", count: total - active, share: total ? (total - active) / total : 0 }],
      evidence: [
        { type: "metric", label: "Active customers", value: active },
        { type: "metric", label: "Total customers", value: total },
      ],
    });
  }

  const topPath = await query<{ path: string; count: string }>(
    `
      SELECT path, COUNT(*)::text AS count
      FROM tracking_events
      WHERE user_id = $1 AND event_type = 'page_view'
      GROUP BY path
      ORDER BY COUNT(*) DESC
      LIMIT 1
    `,
    [workspaceId],
  );
  const top = topPath.rows[0];
  if (top && Number(top.count) >= 3) {
    await upsertInsight({
      workspaceId,
      dedupeKey: `top_page_${top.path}`,
      title: `Strong traffic on ${top.path}`,
      description: "This page is the top entry point and may deserve conversion optimization.",
      insightType: "opportunity",
      impact: "low",
      confidence: "high",
      affectedCount: Number(top.count),
      metricName: "page_views",
      currentValue: Number(top.count),
      drivers: [{ label: top.path, count: Number(top.count), share: 1 }],
      evidence: [{ type: "page", label: "Top page", value: top.path }],
    });
  }
}

async function upsertInsight(input: {
  workspaceId: string;
  dedupeKey: string;
  title: string;
  description: string;
  insightType: string;
  impact: string;
  confidence: string;
  affectedCount: number;
  metricName?: string;
  currentValue?: number;
  baselineValue?: number;
  drivers?: InsightDriver[];
  evidence?: InsightEvidence[];
}) {
  const existing = await query<{ id: string }>(
    `
      SELECT id FROM insights
      WHERE workspace_id = $1
        AND metric_name = $2
        AND status IN ('needs_review', 'confirmed', 'actioned')
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [input.workspaceId, input.dedupeKey],
  );

  if (existing.rows[0]) {
    await query(
      `
        UPDATE insights
        SET affected_count = $3,
            current_value = $4,
            drivers = $5::jsonb,
            evidence = $6::jsonb,
            updated_at = now()
        WHERE id = $1 AND workspace_id = $2
      `,
      [
        existing.rows[0].id,
        input.workspaceId,
        input.affectedCount,
        input.currentValue ?? null,
        JSON.stringify(input.drivers ?? []),
        JSON.stringify(input.evidence ?? []),
      ],
    );
    await maybeTriggerInsightAutomation({
      workspaceId: input.workspaceId,
      insightId: existing.rows[0].id,
      title: input.title,
      impact: input.impact,
    });
    return existing.rows[0].id;
  }

  const id = createId("ins");
  await query(
    `
      INSERT INTO insights (
        id, workspace_id, title, description, insight_type, impact, confidence,
        affected_count, metric_name, current_value, baseline_value, drivers, evidence
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb)
    `,
    [
      id,
      input.workspaceId,
      input.title,
      input.description,
      input.insightType,
      input.impact,
      input.confidence,
      input.affectedCount,
      input.dedupeKey,
      input.currentValue ?? null,
      input.baselineValue ?? null,
      JSON.stringify(input.drivers ?? []),
      JSON.stringify(input.evidence ?? []),
    ],
  );
  await maybeTriggerInsightAutomation({
    workspaceId: input.workspaceId,
    insightId: id,
    title: input.title,
    impact: input.impact,
  });
  return id;
}

async function maybeTriggerInsightAutomation(input: {
  workspaceId: string;
  insightId: string;
  title: string;
  impact: string;
}) {
  const owner = await query<{ email: string }>(
    "SELECT email FROM users WHERE id = $1 LIMIT 1",
    [input.workspaceId],
  );
  const ownerEmail = owner.rows[0]?.email;
  if (!ownerEmail) {
    return;
  }
  await processInsightAutomations({
    workspaceId: input.workspaceId,
    ownerEmail,
    insightId: input.insightId,
    title: input.title,
    impact: input.impact,
    status: "needs_review",
  });
}

export async function listInsights(workspaceId: string): Promise<InsightListItem[]> {
  await generateInsights(workspaceId);
  const result = await query<{
    id: string;
    title: string;
    description: string | null;
    insight_type: string;
    status: string;
    impact: string;
    confidence: string;
    inference_strength: string;
    affected_count: number;
    metric_name: string | null;
    created_at: Date;
  }>(
    `
      SELECT id, title, description, insight_type, status, impact, confidence,
             inference_strength, affected_count, metric_name, created_at
      FROM insights
      WHERE workspace_id = $1
      ORDER BY
        CASE status WHEN 'needs_review' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END,
        CASE impact WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
        created_at DESC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    insightType: row.insight_type,
    status: row.status,
    impact: row.impact,
    confidence: row.confidence,
    inferenceStrength: row.inference_strength,
    affectedCount: row.affected_count,
    metricName: row.metric_name,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function getInsight(workspaceId: string, insightId: string) {
  const result = await query<{
    id: string;
    title: string;
    description: string | null;
    insight_type: string;
    status: string;
    impact: string;
    confidence: string;
    inference_strength: string;
    affected_count: number;
    metric_name: string | null;
    current_value: string | null;
    baseline_value: string | null;
    drivers: InsightDriver[];
    evidence: InsightEvidence[];
    reviewer_note: string | null;
    created_at: Date;
  }>(
    "SELECT * FROM insights WHERE workspace_id = $1 AND id = $2 LIMIT 1",
    [workspaceId, insightId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    insightType: row.insight_type,
    status: row.status,
    impact: row.impact,
    confidence: row.confidence,
    inferenceStrength: row.inference_strength,
    affectedCount: row.affected_count,
    metricName: row.metric_name,
    currentValue: row.current_value === null ? null : Number(row.current_value),
    baselineValue: row.baseline_value === null ? null : Number(row.baseline_value),
    drivers: row.drivers ?? [],
    evidence: row.evidence ?? [],
    reviewerNote: row.reviewer_note,
    createdAt: row.created_at.toISOString(),
  };
}

export async function reviewInsight(input: {
  workspaceId: string;
  insightId: string;
  status: "confirmed" | "dismissed";
  reviewerNote?: string;
}) {
  await query(
    `
      UPDATE insights
      SET status = $3, reviewer_note = $4, reviewed_at = now(), updated_at = now()
      WHERE workspace_id = $1 AND id = $2
    `,
    [input.workspaceId, input.insightId, input.status, input.reviewerNote ?? null],
  );
}
