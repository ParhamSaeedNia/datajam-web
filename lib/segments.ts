import { createId } from "./crypto";
import { query } from "./db";

export interface SegmentCondition {
  field: string;
  operator: "eq" | "neq" | "gte" | "lte" | "contains";
  value: string | number | boolean;
}

export interface SegmentDefinition {
  logic: "and" | "or";
  conditions: SegmentCondition[];
}

export interface SegmentListItem {
  id: string;
  name: string;
  description: string | null;
  segmentType: string;
  status: string;
  memberCount: number;
  isSuggested: boolean;
  lastRefreshedAt: string | null;
  definition: SegmentDefinition;
}

interface CustomerWithState {
  id: string;
  external_id: string | null;
  email: string | null;
  name: string | null;
  event_count: number;
  session_count: number;
  last_seen_at: Date | null;
  last_path: string | null;
  last_event_name: string | null;
  current_state: string | null;
  journey_stage: string | null;
  risk_level: string | null;
}

export async function ensureSuggestedSegments(workspaceId: string) {
  const existing = await query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM segments WHERE workspace_id = $1 AND is_suggested = true",
    [workspaceId],
  );
  if (Number(existing.rows[0]?.count ?? 0) > 0) {
    return;
  }

  const suggested: Array<{
    name: string;
    description: string;
    definition: SegmentDefinition;
  }> = [
    {
      name: "High-risk customers",
      description: "Customers with high risk level from state engine",
      definition: { logic: "and", conditions: [{ field: "risk_level", operator: "eq", value: "high" }] },
    },
    {
      name: "Identified users",
      description: "Customers linked to a known user ID",
      definition: { logic: "and", conditions: [{ field: "has_external_id", operator: "eq", value: true }] },
    },
    {
      name: "Dormant 14+ days",
      description: "No activity for two weeks or more",
      definition: { logic: "and", conditions: [{ field: "journey_stage", operator: "eq", value: "dormant" }] },
    },
  ];

  for (const segment of suggested) {
    await createSegment({
      workspaceId,
      name: segment.name,
      description: segment.description,
      definition: segment.definition,
      isSuggested: true,
    });
  }
}

export async function createSegment(input: {
  workspaceId: string;
  name: string;
  description?: string;
  definition: SegmentDefinition;
  isSuggested?: boolean;
}) {
  const id = createId("seg");
  await query(
    `
      INSERT INTO segments (id, workspace_id, name, description, definition, is_suggested)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6)
    `,
    [
      id,
      input.workspaceId,
      input.name,
      input.description ?? null,
      JSON.stringify(input.definition),
      input.isSuggested ?? false,
    ],
  );
  await refreshSegmentCount(input.workspaceId, id);
  return id;
}

export async function listSegments(workspaceId: string): Promise<SegmentListItem[]> {
  await ensureSuggestedSegments(workspaceId);
  const result = await query<{
    id: string;
    name: string;
    description: string | null;
    segment_type: string;
    status: string;
    member_count: number;
    is_suggested: boolean;
    last_refreshed_at: Date | null;
    definition: SegmentDefinition;
  }>(
    `
      SELECT id, name, description, segment_type, status, member_count, is_suggested, last_refreshed_at, definition
      FROM segments
      WHERE workspace_id = $1 AND status = 'active'
      ORDER BY is_suggested DESC, updated_at DESC
    `,
    [workspaceId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    segmentType: row.segment_type,
    status: row.status,
    memberCount: row.member_count,
    isSuggested: row.is_suggested,
    lastRefreshedAt: row.last_refreshed_at?.toISOString() ?? null,
    definition: row.definition,
  }));
}

export async function getSegmentMembers(workspaceId: string, segmentId: string, limit = 100) {
  const segment = await query<{ definition: SegmentDefinition }>(
    "SELECT definition FROM segments WHERE workspace_id = $1 AND id = $2 LIMIT 1",
    [workspaceId, segmentId],
  );
  const definition = segment.rows[0]?.definition;
  if (!definition) {
    return [];
  }

  const customers = await loadCustomersWithState(workspaceId);
  return customers.filter((customer) => matchesSegment(customer, definition)).slice(0, limit);
}

export async function refreshSegmentCount(workspaceId: string, segmentId: string) {
  const members = await getSegmentMembers(workspaceId, segmentId, 10000);
  await query(
    `
      UPDATE segments
      SET member_count = $3, last_refreshed_at = now(), updated_at = now()
      WHERE workspace_id = $1 AND id = $2
    `,
    [workspaceId, segmentId, members.length],
  );
  return members.length;
}

export async function refreshAllSegmentCounts(workspaceId: string) {
  const segments = await listSegments(workspaceId);
  for (const segment of segments) {
    await refreshSegmentCount(workspaceId, segment.id);
  }
}

async function loadCustomersWithState(workspaceId: string): Promise<CustomerWithState[]> {
  const result = await query<CustomerWithState>(
    `
      SELECT
        c.id, c.external_id, c.email, c.name, c.event_count, c.session_count,
        c.last_seen_at, c.last_path, c.last_event_name,
        cs.current_state, cs.journey_stage, cs.risk_level
      FROM customers c
      LEFT JOIN customer_states cs ON cs.customer_id = c.id
      WHERE c.workspace_id = $1
    `,
    [workspaceId],
  );
  return result.rows;
}

function matchesSegment(customer: CustomerWithState, definition: SegmentDefinition): boolean {
  const results = definition.conditions.map((condition) => matchesCondition(customer, condition));
  return definition.logic === "or" ? results.some(Boolean) : results.every(Boolean);
}

function matchesCondition(customer: CustomerWithState, condition: SegmentCondition): boolean {
  const value = readField(customer, condition.field);
  switch (condition.operator) {
    case "eq":
      return value === condition.value;
    case "neq":
      return value !== condition.value;
    case "gte":
      return typeof value === "number" && typeof condition.value === "number" && value >= condition.value;
    case "lte":
      return typeof value === "number" && typeof condition.value === "number" && value <= condition.value;
    case "contains":
      return typeof value === "string" && String(value).includes(String(condition.value));
    default:
      return false;
  }
}

function readField(customer: CustomerWithState, field: string): string | number | boolean | null {
  switch (field) {
    case "risk_level":
      return customer.risk_level ?? "none";
    case "journey_stage":
      return customer.journey_stage ?? "discovered";
    case "current_state":
      return customer.current_state ?? "new";
    case "event_count":
      return customer.event_count;
    case "session_count":
      return customer.session_count;
    case "has_external_id":
      return Boolean(customer.external_id);
    case "last_event_name":
      return customer.last_event_name ?? "";
    case "last_path":
      return customer.last_path ?? "";
    case "days_since_last_seen": {
      if (!customer.last_seen_at) {
        return 999;
      }
      return (Date.now() - customer.last_seen_at.getTime()) / (1000 * 60 * 60 * 24);
    }
    default:
      return null;
  }
}
