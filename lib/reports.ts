import { createId } from "./crypto";
import { query } from "./db";

export interface ExploreOverview {
  eventsByDay: Array<{ date: string; count: number }>;
  topEvents: Array<{ eventName: string; count: number }>;
  topSources: Array<{ source: string; count: number }>;
  customerGrowth: Array<{ date: string; count: number }>;
  funnel: {
    events: number;
    customers: number;
    identified: number;
    insights: number;
    actions: number;
    resolvedActions: number;
  };
}

export interface SavedReportItem {
  id: string;
  name: string;
  reportType: string;
  createdAt: string;
}

export async function getExploreOverview(workspaceId: string): Promise<ExploreOverview> {
  const [eventsByDay, topEvents, topSources, customerGrowth, funnel] = await Promise.all([
    query<{ day: string; count: string }>(
      `
        SELECT to_char(date_trunc('day', occurred_at), 'YYYY-MM-DD') AS day, COUNT(*)::text AS count
        FROM tracking_events
        WHERE user_id = $1 AND occurred_at >= now() - interval '14 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      [workspaceId],
    ),
    query<{ event_name: string; count: string }>(
      `
        SELECT event_name, COUNT(*)::text AS count
        FROM tracking_events
        WHERE user_id = $1
        GROUP BY event_name
        ORDER BY COUNT(*) DESC
        LIMIT 8
      `,
      [workspaceId],
    ),
    query<{ source: string; count: string }>(
      `
        SELECT COALESCE(source, 'direct') AS source, COUNT(*)::text AS count
        FROM tracking_events
        WHERE user_id = $1
        GROUP BY 1
        ORDER BY COUNT(*) DESC
        LIMIT 6
      `,
      [workspaceId],
    ),
    query<{ day: string; count: string }>(
      `
        SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, COUNT(*)::text AS count
        FROM customers
        WHERE workspace_id = $1 AND created_at >= now() - interval '14 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      [workspaceId],
    ),
    query<{
      events: string;
      customers: string;
      identified: string;
      insights: string;
      actions: string;
      resolved_actions: string;
    }>(
      `
        SELECT
          (SELECT COUNT(*)::text FROM tracking_events WHERE user_id = $1) AS events,
          (SELECT COUNT(*)::text FROM customers WHERE workspace_id = $1) AS customers,
          (SELECT COUNT(*)::text FROM customers WHERE workspace_id = $1 AND external_id IS NOT NULL) AS identified,
          (SELECT COUNT(*)::text FROM insights WHERE workspace_id = $1) AS insights,
          (SELECT COUNT(*)::text FROM actions WHERE workspace_id = $1) AS actions,
          (SELECT COUNT(*)::text FROM actions WHERE workspace_id = $1 AND status = 'resolved') AS resolved_actions
      `,
      [workspaceId],
    ),
  ]);

  const funnelRow = funnel.rows[0];
  return {
    eventsByDay: eventsByDay.rows.map((row) => ({
      date: row.day,
      count: Number(row.count),
    })),
    topEvents: topEvents.rows.map((row) => ({
      eventName: row.event_name,
      count: Number(row.count),
    })),
    topSources: topSources.rows.map((row) => ({
      source: row.source,
      count: Number(row.count),
    })),
    customerGrowth: customerGrowth.rows.map((row) => ({
      date: row.day,
      count: Number(row.count),
    })),
    funnel: {
      events: Number(funnelRow?.events ?? 0),
      customers: Number(funnelRow?.customers ?? 0),
      identified: Number(funnelRow?.identified ?? 0),
      insights: Number(funnelRow?.insights ?? 0),
      actions: Number(funnelRow?.actions ?? 0),
      resolvedActions: Number(funnelRow?.resolved_actions ?? 0),
    },
  };
}

export async function listSavedReports(workspaceId: string): Promise<SavedReportItem[]> {
  const result = await query<{
    id: string;
    name: string;
    report_type: string;
    created_at: Date;
  }>(
    `
      SELECT id, name, report_type, created_at
      FROM saved_reports
      WHERE workspace_id = $1
      ORDER BY created_at DESC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    reportType: row.report_type,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function saveExploreReport(input: {
  workspaceId: string;
  name: string;
}) {
  const overview = await getExploreOverview(input.workspaceId);
  const id = createId("rpt");
  await query(
    `
      INSERT INTO saved_reports (id, workspace_id, name, report_type, definition)
      VALUES ($1, $2, $3, 'explore_snapshot', $4::jsonb)
    `,
    [id, input.workspaceId, input.name, JSON.stringify(overview)],
  );
  return id;
}

export async function getSavedReport(workspaceId: string, reportId: string) {
  const result = await query<{
    id: string;
    name: string;
    report_type: string;
    definition: ExploreOverview;
    created_at: Date;
  }>(
    "SELECT id, name, report_type, definition, created_at FROM saved_reports WHERE workspace_id = $1 AND id = $2",
    [workspaceId, reportId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    reportType: row.report_type,
    definition: row.definition,
    createdAt: row.created_at.toISOString(),
  };
}
