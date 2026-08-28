import { query } from "./db";

export interface CustomerContext {
  customerId: string;
  workspaceId: string;
  externalId: string | null;
  traits: Record<string, unknown>;
  eventCount: number;
  sessionCount: number;
  lastSeenAt: Date | null;
  lastEventName: string | null;
  daysSinceLastSeen: number | null;
  hoursSinceLastSeen: number | null;
}

export interface StateEvaluation {
  currentState: string;
  journeyStage: string;
  riskLevel: "none" | "low" | "medium" | "high";
  riskReasons: string[];
  flags: Record<string, boolean>;
  matchedRuleId: string | null;
}

interface StateRuleRow {
  id: string;
  name: string;
  priority: number;
  conditions: Record<string, unknown>;
  outputs: Record<string, unknown>;
}

export async function recomputeCustomerState(input: {
  workspaceId: string;
  customerId: string;
  sourceEventName?: string;
}) {
  const context = await loadCustomerContext(input.workspaceId, input.customerId);
  if (!context) {
    return null;
  }

  const rules = await loadStateRules(input.workspaceId);
  const evaluation = evaluateRules(context, rules);
  return persistCustomerState({
    workspaceId: input.workspaceId,
    customerId: input.customerId,
    evaluation,
    sourceEventName: input.sourceEventName,
  });
}

async function loadCustomerContext(workspaceId: string, customerId: string): Promise<CustomerContext | null> {
  const result = await query<{
    id: string;
    external_id: string | null;
    traits: Record<string, unknown>;
    event_count: number;
    session_count: number;
    last_seen_at: Date | null;
    last_event_name: string | null;
  }>(
    `
      SELECT id, external_id, traits, event_count, session_count, last_seen_at, last_event_name
      FROM customers
      WHERE workspace_id = $1 AND id = $2
      LIMIT 1
    `,
    [workspaceId, customerId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const now = Date.now();
  const lastSeenMs = row.last_seen_at?.getTime() ?? null;
  const hoursSinceLastSeen = lastSeenMs === null ? null : (now - lastSeenMs) / (1000 * 60 * 60);
  const daysSinceLastSeen = hoursSinceLastSeen === null ? null : hoursSinceLastSeen / 24;

  return {
    customerId: row.id,
    workspaceId,
    externalId: row.external_id,
    traits: row.traits ?? {},
    eventCount: row.event_count,
    sessionCount: row.session_count,
    lastSeenAt: row.last_seen_at,
    lastEventName: row.last_event_name,
    daysSinceLastSeen,
    hoursSinceLastSeen,
  };
}

async function loadStateRules(workspaceId: string): Promise<StateRuleRow[]> {
  const result = await query<StateRuleRow>(
    `
      SELECT id, name, priority, conditions, outputs
      FROM state_rules
      WHERE status = 'published' AND (workspace_id IS NULL OR workspace_id = $1)
      ORDER BY priority ASC, name ASC
    `,
    [workspaceId],
  );
  return result.rows;
}

function evaluateRules(context: CustomerContext, rules: StateRuleRow[]): StateEvaluation {
  const flags = {
    declared_pause: Boolean(context.traits.declared_pause ?? context.traits.declaredPause),
    treatment_completed: Boolean(context.traits.treatment_completed ?? context.traits.treatmentCompleted),
  };

  let evaluation: StateEvaluation = {
    currentState: "new",
    journeyStage: "discovered",
    riskLevel: "none",
    riskReasons: [],
    flags,
    matchedRuleId: null,
  };

  for (const rule of rules) {
    if (!matchesConditions(context, rule.conditions, flags)) {
      continue;
    }
    evaluation = applyOutputs(evaluation, rule.outputs, rule.id);
    if (rule.conditions.traitFlag) {
      break;
    }
  }

  return evaluation;
}

function matchesConditions(
  context: CustomerContext,
  conditions: Record<string, unknown>,
  flags: Record<string, boolean>,
): boolean {
  if (conditions.traitFlag) {
    return Boolean(flags[String(conditions.traitFlag)]);
  }
  if (conditions.hasExternalId === true && !context.externalId) {
    return false;
  }
  if (typeof conditions.minEventCount === "number" && context.eventCount < conditions.minEventCount) {
    return false;
  }
  if (
    typeof conditions.daysSinceLastSeenGte === "number" &&
    (context.daysSinceLastSeen === null || context.daysSinceLastSeen < conditions.daysSinceLastSeenGte)
  ) {
    return false;
  }
  if (
    typeof conditions.seenWithinHours === "number" &&
    (context.hoursSinceLastSeen === null || context.hoursSinceLastSeen > conditions.seenWithinHours)
  ) {
    return false;
  }
  return Object.keys(conditions).length > 0;
}

function applyOutputs(
  current: StateEvaluation,
  outputs: Record<string, unknown>,
  ruleId: string,
): StateEvaluation {
  const next = { ...current, matchedRuleId: ruleId };
  if (typeof outputs.current_state === "string") {
    next.currentState = outputs.current_state;
  }
  if (typeof outputs.journey_stage === "string") {
    next.journeyStage = outputs.journey_stage;
  }
  if (typeof outputs.risk_level === "string") {
    next.riskLevel = outputs.risk_level as StateEvaluation["riskLevel"];
  }
  if (typeof outputs.risk_reason === "string") {
    next.riskReasons = [...new Set([...next.riskReasons, outputs.risk_reason])];
  }
  if (outputs.risk_level === "none") {
    next.riskReasons = [];
  }
  return next;
}

async function persistCustomerState(input: {
  workspaceId: string;
  customerId: string;
  evaluation: StateEvaluation;
  sourceEventName?: string;
}) {
  const existing = await query<{
    current_state: string;
    journey_stage: string;
    risk_level: string;
  }>(
    "SELECT current_state, journey_stage, risk_level FROM customer_states WHERE customer_id = $1",
    [input.customerId],
  );
  const previous = existing.rows[0];
  const changed =
    !previous ||
    previous.current_state !== input.evaluation.currentState ||
    previous.journey_stage !== input.evaluation.journeyStage ||
    previous.risk_level !== input.evaluation.riskLevel;

  await query(
    `
      INSERT INTO customer_states (
        customer_id, workspace_id, current_state, previous_state, journey_stage,
        risk_level, risk_reasons, flags, state_entered_at, last_computed_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, now(), now())
      ON CONFLICT (customer_id) DO UPDATE
      SET current_state = EXCLUDED.current_state,
          previous_state = CASE
            WHEN customer_states.current_state IS DISTINCT FROM EXCLUDED.current_state
            THEN customer_states.current_state
            ELSE customer_states.previous_state
          END,
          journey_stage = EXCLUDED.journey_stage,
          risk_level = EXCLUDED.risk_level,
          risk_reasons = EXCLUDED.risk_reasons,
          flags = EXCLUDED.flags,
          state_entered_at = CASE
            WHEN customer_states.current_state IS DISTINCT FROM EXCLUDED.current_state
            THEN now()
            ELSE customer_states.state_entered_at
          END,
          last_computed_at = now()
    `,
    [
      input.customerId,
      input.workspaceId,
      input.evaluation.currentState,
      previous?.current_state ?? null,
      input.evaluation.journeyStage,
      input.evaluation.riskLevel,
      JSON.stringify(input.evaluation.riskReasons),
      JSON.stringify(input.evaluation.flags),
    ],
  );

  if (changed) {
    await query(
      `
        INSERT INTO customer_state_history (
          customer_id, workspace_id, from_state, to_state, journey_stage,
          risk_level, risk_reasons, source_event_name, rule_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
      `,
      [
        input.customerId,
        input.workspaceId,
        previous?.current_state ?? null,
        input.evaluation.currentState,
        input.evaluation.journeyStage,
        input.evaluation.riskLevel,
        JSON.stringify(input.evaluation.riskReasons),
        input.sourceEventName ?? null,
        input.evaluation.matchedRuleId,
      ],
    );
  }

  return {
    changed,
    previousRisk: previous?.risk_level ?? null,
    currentRisk: input.evaluation.riskLevel,
  };
}

export async function recomputeAllCustomerStates(workspaceId: string) {
  const customers = await query<{ id: string }>(
    "SELECT id FROM customers WHERE workspace_id = $1",
    [workspaceId],
  );
  for (const customer of customers.rows) {
    await recomputeCustomerState({ workspaceId, customerId: customer.id });
  }
}
