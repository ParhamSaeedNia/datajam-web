import { createId } from "./crypto";
import { query } from "./db";

export interface CustomerRow {
  id: string;
  workspace_id: string;
  external_id: string | null;
  primary_anonymous_id: string | null;
  email: string | null;
  name: string | null;
  traits: Record<string, unknown>;
  first_seen_at: Date | null;
  last_seen_at: Date | null;
  last_path: string | null;
  last_event_name: string | null;
  session_count: number;
  event_count: number;
}

export interface CustomerListItem {
  id: string;
  displayId: string;
  externalId: string | null;
  email: string | null;
  name: string | null;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  lastPath: string | null;
  lastEventName: string | null;
  eventCount: number;
  sessionCount: number;
  currentState: string;
  journeyStage: string;
  riskLevel: string;
  riskReasons: string[];
}

export async function listCustomers(workspaceId: string, limit = 100): Promise<CustomerListItem[]> {
  const result = await query<
    CustomerRow & {
      current_state: string | null;
      journey_stage: string | null;
      risk_level: string | null;
      risk_reasons: string[] | null;
    }
  >(
    `
      SELECT c.*, cs.current_state, cs.journey_stage, cs.risk_level, cs.risk_reasons
      FROM customers c
      LEFT JOIN customer_states cs ON cs.customer_id = c.id
      WHERE c.workspace_id = $1
      ORDER BY c.last_seen_at DESC NULLS LAST, c.created_at DESC
      LIMIT $2
    `,
    [workspaceId, limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    displayId: row.external_id ?? row.primary_anonymous_id?.slice(0, 12) ?? row.id,
    externalId: row.external_id,
    email: row.email,
    name: row.name,
    firstSeenAt: row.first_seen_at?.toISOString() ?? null,
    lastSeenAt: row.last_seen_at?.toISOString() ?? null,
    lastPath: row.last_path,
    lastEventName: row.last_event_name,
    eventCount: row.event_count,
    sessionCount: row.session_count,
    currentState: row.current_state ?? "new",
    journeyStage: row.journey_stage ?? "discovered",
    riskLevel: row.risk_level ?? "none",
    riskReasons: Array.isArray(row.risk_reasons) ? row.risk_reasons : [],
  }));
}

export async function getCustomer(workspaceId: string, customerId: string) {
  const result = await query<CustomerRow>(
    "SELECT * FROM customers WHERE workspace_id = $1 AND id = $2 LIMIT 1",
    [workspaceId, customerId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const events = await query<{
    event_name: string;
    event_type: string;
    path: string;
    occurred_at: Date;
    properties: Record<string, unknown>;
  }>(
    `
      SELECT event_name, event_type, path, occurred_at, properties
      FROM tracking_events
      WHERE user_id = $1 AND customer_id = $2
      ORDER BY occurred_at DESC
      LIMIT 50
    `,
    [workspaceId, customerId],
  );

  const state = await query<{
    current_state: string;
    previous_state: string | null;
    journey_stage: string;
    risk_level: string;
    risk_reasons: string[];
    state_entered_at: Date;
    last_computed_at: Date;
  }>(
    "SELECT * FROM customer_states WHERE customer_id = $1 LIMIT 1",
    [customerId],
  );

  return {
    id: row.id,
    displayId: row.external_id ?? row.primary_anonymous_id?.slice(0, 12) ?? row.id,
    externalId: row.external_id,
    email: row.email,
    name: row.name,
    traits: row.traits,
    firstSeenAt: row.first_seen_at?.toISOString() ?? null,
    lastSeenAt: row.last_seen_at?.toISOString() ?? null,
    lastPath: row.last_path,
    lastEventName: row.last_event_name,
    eventCount: row.event_count,
    sessionCount: row.session_count,
    state: state.rows[0]
      ? {
          currentState: state.rows[0].current_state,
          previousState: state.rows[0].previous_state,
          journeyStage: state.rows[0].journey_stage,
          riskLevel: state.rows[0].risk_level,
          riskReasons: state.rows[0].risk_reasons ?? [],
          stateEnteredAt: state.rows[0].state_entered_at.toISOString(),
          lastComputedAt: state.rows[0].last_computed_at.toISOString(),
        }
      : null,
    events: events.rows.map((event) => ({
      eventName: event.event_name,
      eventType: event.event_type,
      path: event.path,
      occurredAt: event.occurred_at.toISOString(),
      properties: event.properties,
    })),
  };
}

export async function findCustomerByAnonymousId(workspaceId: string, anonymousId: string) {
  const link = await query<{ customer_id: string }>(
    "SELECT customer_id FROM identity_links WHERE workspace_id = $1 AND anonymous_id = $2 LIMIT 1",
    [workspaceId, anonymousId],
  );
  if (link.rows[0]) {
    return link.rows[0].customer_id;
  }

  const existing = await query<{ id: string }>(
    "SELECT id FROM customers WHERE workspace_id = $1 AND primary_anonymous_id = $2 LIMIT 1",
    [workspaceId, anonymousId],
  );
  return existing.rows[0]?.id ?? null;
}

export async function getOrCreateAnonymousCustomer(workspaceId: string, anonymousId: string) {
  const existingId = await findCustomerByAnonymousId(workspaceId, anonymousId);
  if (existingId) {
    return existingId;
  }

  const customerId = createId("cust");
  await query(
    `
      INSERT INTO customers (id, workspace_id, primary_anonymous_id, first_seen_at, last_seen_at)
      VALUES ($1, $2, $3, now(), now())
    `,
    [customerId, workspaceId, anonymousId],
  );
  await query(
    `
      INSERT INTO identity_links (workspace_id, anonymous_id, customer_id, method, confidence)
      VALUES ($1, $2, $3, 'anonymous', 'medium')
      ON CONFLICT (workspace_id, anonymous_id) DO NOTHING
    `,
    [workspaceId, anonymousId, customerId],
  );
  return customerId;
}

export async function identifyCustomer(input: {
  workspaceId: string;
  anonymousId: string;
  externalId: string;
  email?: string | null;
  name?: string | null;
  traits?: Record<string, unknown>;
}) {
  let customerId = await findCustomerByAnonymousId(input.workspaceId, input.anonymousId);

  if (!customerId) {
    customerId = createId("cust");
    await query(
      `
        INSERT INTO customers (
          id, workspace_id, external_id, primary_anonymous_id, email, name, traits,
          first_seen_at, last_seen_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, now(), now())
      `,
      [
        customerId,
        input.workspaceId,
        input.externalId,
        input.anonymousId,
        input.email ?? null,
        input.name ?? null,
        JSON.stringify(input.traits ?? {}),
      ],
    );
  } else {
    await query(
      `
        UPDATE customers
        SET external_id = COALESCE($3, external_id),
            email = COALESCE($4, email),
            name = COALESCE($5, name),
            traits = COALESCE(customers.traits, '{}'::jsonb) || COALESCE($6::jsonb, '{}'::jsonb),
            updated_at = now()
        WHERE id = $1 AND workspace_id = $2
      `,
      [
        customerId,
        input.workspaceId,
        input.externalId,
        input.email ?? null,
        input.name ?? null,
        JSON.stringify(input.traits ?? {}),
      ],
    );
  }

  await query(
    `
      INSERT INTO identity_links (workspace_id, anonymous_id, customer_id, method, confidence)
      VALUES ($1, $2, $3, 'identify', 'high')
      ON CONFLICT (workspace_id, anonymous_id)
      DO UPDATE SET customer_id = EXCLUDED.customer_id, method = 'identify', confidence = 'high', linked_at = now()
    `,
    [input.workspaceId, input.anonymousId, customerId],
  );

  await query(
    "UPDATE tracking_events SET customer_id = $1 WHERE user_id = $2 AND anonymous_id = $3 AND customer_id IS NULL",
    [customerId, input.workspaceId, input.anonymousId],
  );

  return customerId;
}

export async function touchCustomerFromEvent(input: {
  workspaceId: string;
  customerId: string;
  sessionId: string;
  path: string;
  eventName: string;
  occurredAt: string;
}) {
  await query(
    `
      UPDATE customers
      SET last_seen_at = GREATEST(COALESCE(last_seen_at, $5::timestamptz), $5::timestamptz),
          first_seen_at = LEAST(COALESCE(first_seen_at, $5::timestamptz), $5::timestamptz),
          last_path = $3,
          last_event_name = $4,
          event_count = event_count + 1,
          session_count = (
            SELECT COUNT(DISTINCT session_id)
            FROM tracking_events
            WHERE user_id = $1 AND customer_id = $2
          ),
          updated_at = now()
      WHERE id = $2 AND workspace_id = $1
    `,
    [input.workspaceId, input.customerId, input.path, input.eventName, input.occurredAt],
  );
}
