import { query } from "./db";

export interface DataHealthCheck {
  id: string;
  label: string;
  status: "healthy" | "warning" | "critical";
  value: string;
  detail: string;
}

export interface DataHealthOverview {
  score: number;
  checks: DataHealthCheck[];
  lastEventAt: string | null;
  unknownEventCount: number;
}

export async function getDataHealthOverview(workspaceId: string): Promise<DataHealthOverview> {
  const [
    eventStats,
    customerStats,
    stateStats,
    unknownEvents,
    lastSync,
  ] = await Promise.all([
    query<{ total: string; last_at: Date | null; last_day: string }>(
      `
        SELECT
          COUNT(*)::text AS total,
          MAX(occurred_at) AS last_at,
          COUNT(*) FILTER (WHERE occurred_at >= now() - interval '24 hours')::text AS last_day
        FROM tracking_events
        WHERE user_id = $1
      `,
      [workspaceId],
    ),
    query<{ total: string; identified: string }>(
      `
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE external_id IS NOT NULL)::text AS identified
        FROM customers
        WHERE workspace_id = $1
      `,
      [workspaceId],
    ),
    query<{ total: string; with_state: string }>(
      `
        SELECT
          COUNT(c.id)::text AS total,
          COUNT(cs.customer_id)::text AS with_state
        FROM customers c
        LEFT JOIN customer_states cs ON cs.customer_id = c.id
        WHERE c.workspace_id = $1
      `,
      [workspaceId],
    ),
    query<{ count: string }>(
      `
        SELECT COUNT(DISTINCT te.event_name)::text AS count
        FROM tracking_events te
        LEFT JOIN event_dictionary ed
          ON ed.event_name = te.event_name
          AND (ed.workspace_id IS NULL OR ed.workspace_id = $1)
        WHERE te.user_id = $1 AND ed.id IS NULL
      `,
      [workspaceId],
    ),
    query<{ status: string; completed_at: Date | null }>(
      `
        SELECT status, completed_at
        FROM sync_runs
        WHERE user_id = $1 AND source = 'stripe'
        ORDER BY started_at DESC
        LIMIT 1
      `,
      [workspaceId],
    ),
  ]);

  const totalEvents = Number(eventStats.rows[0]?.total ?? 0);
  const eventsLastDay = Number(eventStats.rows[0]?.last_day ?? 0);
  const lastEventAt = eventStats.rows[0]?.last_at?.toISOString() ?? null;
  const totalCustomers = Number(customerStats.rows[0]?.total ?? 0);
  const identifiedCustomers = Number(customerStats.rows[0]?.identified ?? 0);
  const customersWithState = Number(stateStats.rows[0]?.with_state ?? 0);
  const unknownEventCount = Number(unknownEvents.rows[0]?.count ?? 0);
  const stripeSync = lastSync.rows[0];

  const checks: DataHealthCheck[] = [];

  if (totalEvents === 0) {
    checks.push({
      id: "event_freshness",
      label: "Event ingest",
      status: "critical",
      value: "No events",
      detail: "No tracking events have been received yet.",
    });
  } else if (!lastEventAt || Date.now() - new Date(lastEventAt).getTime() > 48 * 60 * 60 * 1000) {
    checks.push({
      id: "event_freshness",
      label: "Event ingest",
      status: "warning",
      value: "Stale",
      detail: `Last event ${lastEventAt ? new Date(lastEventAt).toLocaleString() : "unknown"}.`,
    });
  } else {
    checks.push({
      id: "event_freshness",
      label: "Event ingest",
      status: "healthy",
      value: `${eventsLastDay} / 24h`,
      detail: `${totalEvents.toLocaleString()} total events ingested.`,
    });
  }

  const identityRate = totalCustomers ? Math.round((identifiedCustomers / totalCustomers) * 100) : 0;
  checks.push({
    id: "identity_coverage",
    label: "Identity resolution",
    status: identityRate >= 30 || totalCustomers < 5 ? "healthy" : "warning",
    value: `${identityRate}%`,
    detail: `${identifiedCustomers} of ${totalCustomers} customers have an external ID.`,
  });

  const stateRate = totalCustomers ? Math.round((customersWithState / totalCustomers) * 100) : 0;
  checks.push({
    id: "state_coverage",
    label: "State engine coverage",
    status: stateRate >= 80 || totalCustomers === 0 ? "healthy" : "warning",
    value: `${stateRate}%`,
    detail: `${customersWithState} customers have computed state.`,
  });

  checks.push({
    id: "event_dictionary",
    label: "Event dictionary",
    status: unknownEventCount === 0 ? "healthy" : unknownEventCount <= 3 ? "warning" : "critical",
    value: `${unknownEventCount} unknown`,
    detail:
      unknownEventCount === 0
        ? "All ingested event names are documented."
        : "Some event names are not in the event dictionary.",
  });

  if (!stripeSync) {
    checks.push({
      id: "stripe_sync",
      label: "Stripe sync",
      status: "warning",
      value: "Not synced",
      detail: "No Stripe sync runs recorded yet.",
    });
  } else if (stripeSync.status === "failed") {
    checks.push({
      id: "stripe_sync",
      label: "Stripe sync",
      status: "critical",
      value: "Failed",
      detail: "Latest Stripe sync run failed.",
    });
  } else {
    checks.push({
      id: "stripe_sync",
      label: "Stripe sync",
      status: "healthy",
      value: "OK",
      detail: stripeSync.completed_at
        ? `Last sync ${new Date(stripeSync.completed_at).toLocaleString()}.`
        : "Sync in progress or recently started.",
    });
  }

  const weights = { healthy: 1, warning: 0.6, critical: 0.2 };
  const score = Math.round(
    (checks.reduce((sum, check) => sum + weights[check.status], 0) / checks.length) * 100,
  );

  return {
    score,
    checks,
    lastEventAt,
    unknownEventCount,
  };
}
