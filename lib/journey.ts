import { query } from "./db";

export interface JourneyOverview {
  topPages: Array<{ path: string; views: number; uniqueVisitors: number }>;
  topTransitions: Array<{ from: string; to: string; count: number; dropOffRate: number }>;
  stageCounts: Array<{ stage: string; count: number }>;
  retentionBySession: Array<{ sessionNumber: number; customers: number }>;
}

export async function getJourneyOverview(workspaceId: string): Promise<JourneyOverview> {
  const topPages = await query<{ path: string; views: string; visitors: string }>(
    `
      SELECT path, COUNT(*)::text AS views, COUNT(DISTINCT customer_id)::text AS visitors
      FROM tracking_events
      WHERE user_id = $1 AND event_type = 'page_view'
      GROUP BY path
      ORDER BY COUNT(*) DESC
      LIMIT 8
    `,
    [workspaceId],
  );

  const transitions = await query<{ from_path: string; to_path: string; count: string }>(
    `
      WITH ordered AS (
        SELECT
          customer_id,
          session_id,
          path,
          occurred_at,
          LAG(path) OVER (
            PARTITION BY customer_id, session_id
            ORDER BY occurred_at
          ) AS previous_path
        FROM tracking_events
        WHERE user_id = $1 AND event_type = 'page_view' AND customer_id IS NOT NULL
      )
      SELECT previous_path AS from_path, path AS to_path, COUNT(*)::text AS count
      FROM ordered
      WHERE previous_path IS NOT NULL AND previous_path <> path
      GROUP BY previous_path, path
      ORDER BY COUNT(*) DESC
      LIMIT 8
    `,
    [workspaceId],
  );

  const stageCounts = await query<{ stage: string; count: string }>(
    `
      SELECT COALESCE(journey_stage, 'discovered') AS stage, COUNT(*)::text AS count
      FROM customer_states
      WHERE workspace_id = $1
      GROUP BY 1
      ORDER BY COUNT(*) DESC
    `,
    [workspaceId],
  );

  const retention = await query<{ session_number: string; customers: string }>(
    `
      WITH session_numbers AS (
        SELECT
          customer_id,
          session_id,
          DENSE_RANK() OVER (
            PARTITION BY customer_id
            ORDER BY MIN(occurred_at)
          ) AS session_number
        FROM tracking_events
        WHERE user_id = $1 AND customer_id IS NOT NULL
        GROUP BY customer_id, session_id
      )
      SELECT session_number::text, COUNT(DISTINCT customer_id)::text AS customers
      FROM session_numbers
      WHERE session_number <= 5
      GROUP BY session_number
      ORDER BY session_number
    `,
    [workspaceId],
  );

  const transitionRows = transitions.rows.map((row) => {
    const count = Number(row.count);
    const fromViews = topPages.rows.find((page) => page.path === row.from_path);
    const fromCount = fromViews ? Number(fromViews.views) : count;
    return {
      from: row.from_path,
      to: row.to_path,
      count,
      dropOffRate: fromCount ? Math.max(0, 1 - count / fromCount) : 0,
    };
  });

  return {
    topPages: topPages.rows.map((row) => ({
      path: row.path,
      views: Number(row.views),
      uniqueVisitors: Number(row.visitors),
    })),
    topTransitions: transitionRows,
    stageCounts: stageCounts.rows.map((row) => ({
      stage: row.stage,
      count: Number(row.count),
    })),
    retentionBySession: retention.rows.map((row) => ({
      sessionNumber: Number(row.session_number),
      customers: Number(row.customers),
    })),
  };
}
