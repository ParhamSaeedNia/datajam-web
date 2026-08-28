import { query } from "./db";

export interface OutcomeAttribution {
  metricName: string;
  baselineMetric: number;
  currentMetric: number;
  delta: number;
  deltaPercent: number | null;
  attribution: "improved" | "worsened" | "unchanged" | "inconclusive";
}

export async function measureOutcomeAttribution(input: {
  workspaceId: string;
  actionId: string;
  insightId?: string | null;
  customerId?: string | null;
  observationWindowDays?: number;
}): Promise<OutcomeAttribution> {
  const windowDays = input.observationWindowDays ?? 7;
  const metricName = input.insightId ? "affected_customers" : "high_risk_customers";

  let baselineMetric = 0;
  let currentMetric = 0;

  if (input.insightId) {
    const insight = await query<{ affected_count: number; metric_name: string | null }>(
      "SELECT affected_count, metric_name FROM insights WHERE workspace_id = $1 AND id = $2",
      [input.workspaceId, input.insightId],
    );
    const row = insight.rows[0];
    baselineMetric = Number(row?.affected_count ?? 0);
    currentMetric = baselineMetric;
    if (row?.metric_name === "high_risk_customers") {
      const counts = await query<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM customer_states
          WHERE workspace_id = $1 AND risk_level = 'high'
        `,
        [input.workspaceId],
      );
      currentMetric = Number(counts.rows[0]?.count ?? 0);
    } else if (row?.metric_name === "dormant_customers") {
      const counts = await query<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM customer_states
          WHERE workspace_id = $1 AND journey_stage = 'dormant'
        `,
        [input.workspaceId],
      );
      currentMetric = Number(counts.rows[0]?.count ?? 0);
    } else if (row?.metric_name === "activation_rate") {
      const counts = await query<{ active: string; total: string }>(
        `
          SELECT
            COUNT(*) FILTER (WHERE last_seen_at >= now() - interval '7 days')::text AS active,
            COUNT(*)::text AS total
          FROM customers
          WHERE workspace_id = $1
        `,
        [input.workspaceId],
      );
      const active = Number(counts.rows[0]?.active ?? 0);
      const total = Number(counts.rows[0]?.total ?? 0);
      baselineMetric = total ? active / total : 0;
      currentMetric = baselineMetric;
    }
  } else if (input.customerId) {
    const events = await query<{ baseline: string; current: string }>(
      `
        SELECT
          COUNT(*) FILTER (
            WHERE occurred_at < now() - ($3::text || ' days')::interval
          )::text AS baseline,
          COUNT(*) FILTER (
            WHERE occurred_at >= now() - ($3::text || ' days')::interval
          )::text AS current
        FROM tracking_events
        WHERE user_id = $1 AND customer_id = $2
      `,
      [input.workspaceId, input.customerId, String(windowDays)],
    );
    baselineMetric = Number(events.rows[0]?.baseline ?? 0);
    currentMetric = Number(events.rows[0]?.current ?? 0);
  } else {
    const counts = await query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM actions
        WHERE workspace_id = $1 AND status IN ('todo', 'in_progress', 'waiting')
      `,
      [input.workspaceId],
    );
    baselineMetric = Number(counts.rows[0]?.count ?? 0);
    currentMetric = baselineMetric;
  }

  const delta = currentMetric - baselineMetric;
  const deltaPercent =
    baselineMetric === 0 ? null : Math.round(((delta / baselineMetric) * 100 + Number.EPSILON) * 10) / 10;

  let attribution: OutcomeAttribution["attribution"] = "inconclusive";
  if (metricName.includes("risk") || metricName.includes("dormant") || metricName === "affected_customers") {
    if (delta < 0) {
      attribution = "improved";
    } else if (delta > 0) {
      attribution = "worsened";
    } else {
      attribution = "unchanged";
    }
  } else if (delta > 0) {
    attribution = "improved";
  } else if (delta < 0) {
    attribution = "worsened";
  } else {
    attribution = "unchanged";
  }

  return {
    metricName,
    baselineMetric,
    currentMetric,
    delta,
    deltaPercent,
    attribution,
  };
}
