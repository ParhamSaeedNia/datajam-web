import { Pool, type QueryResultRow } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  datajamPool?: Pool;
  datajamSchemaReady?: Promise<void>;
};

export const pool =
  globalForDb.datajamPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL ?? "postgresql://localhost:5432/datajam",
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.datajamPool = pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
) {
  await ensureSchema();
  return pool.query<T>(sql, params);
}

export function ensureSchema() {
  globalForDb.datajamSchemaReady ??= createSchema();
  return globalForDb.datajamSchemaReady;
}

async function createSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id text PRIMARY KEY,
      google_sub text UNIQUE NOT NULL,
      email text UNIQUE NOT NULL,
      name text,
      avatar_url text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash text PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id text PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      key_prefix text NOT NULL,
      key_hash text UNIQUE NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      revoked_at timestamptz,
      last_used_at timestamptz
    );

    CREATE TABLE IF NOT EXISTS sync_runs (
      id text PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      api_key_id text REFERENCES api_keys(id) ON DELETE SET NULL,
      source text NOT NULL,
      mode text NOT NULL,
      status text NOT NULL DEFAULT 'running',
      error text,
      started_at timestamptz NOT NULL DEFAULT now(),
      completed_at timestamptz
    );

    CREATE TABLE IF NOT EXISTS checkpoints (
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      resource text NOT NULL,
      last_cursor text,
      last_created bigint,
      last_updated bigint,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, resource)
    );

    CREATE TABLE IF NOT EXISTS raw_objects (
      id bigserial PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      api_key_id text REFERENCES api_keys(id) ON DELETE SET NULL,
      source text NOT NULL,
      resource text NOT NULL,
      external_id text NOT NULL,
      object_created bigint,
      object_updated bigint,
      payload jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, source, resource, external_id)
    );

    CREATE TABLE IF NOT EXISTS normalized_records (
      id bigserial PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      api_key_id text REFERENCES api_keys(id) ON DELETE SET NULL,
      source text NOT NULL,
      resource text NOT NULL,
      external_id text NOT NULL,
      object_created bigint,
      object_updated bigint,
      is_deleted boolean NOT NULL DEFAULT false,
      data jsonb NOT NULL,
      raw_object_external_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, source, resource, external_id)
    );

    CREATE TABLE IF NOT EXISTS tracking_events (
      id bigserial PRIMARY KEY,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      api_key_id text REFERENCES api_keys(id) ON DELETE SET NULL,
      anonymous_id text NOT NULL,
      session_id text NOT NULL,
      event_name text NOT NULL,
      event_type text NOT NULL,
      path text NOT NULL,
      url text,
      title text,
      referrer text,
      source text,
      medium text,
      campaign text,
      properties jsonb NOT NULL DEFAULT '{}'::jsonb,
      user_agent text,
      language text,
      screen_width integer,
      screen_height integer,
      occurred_at timestamptz NOT NULL DEFAULT now(),
      ingested_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_tracking_events_user_occurred_at
      ON tracking_events(user_id, occurred_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tracking_events_user_name
      ON tracking_events(user_id, event_name);
    CREATE INDEX IF NOT EXISTS idx_raw_objects_user_resource
      ON raw_objects(user_id, resource);

    CREATE TABLE IF NOT EXISTS event_dictionary (
      id text PRIMARY KEY,
      workspace_id text REFERENCES users(id) ON DELETE CASCADE,
      event_name text NOT NULL,
      event_type text NOT NULL,
      description text,
      required_properties jsonb NOT NULL DEFAULT '[]'::jsonb,
      version integer NOT NULL DEFAULT 1,
      is_system boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (workspace_id, event_name)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      external_id text,
      primary_anonymous_id text,
      email text,
      name text,
      traits jsonb NOT NULL DEFAULT '{}'::jsonb,
      first_seen_at timestamptz,
      last_seen_at timestamptz,
      last_path text,
      last_event_name text,
      session_count integer NOT NULL DEFAULT 0,
      event_count integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_workspace_external
      ON customers(workspace_id, external_id)
      WHERE external_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_customers_workspace_last_seen
      ON customers(workspace_id, last_seen_at DESC);

    CREATE TABLE IF NOT EXISTS identity_links (
      id bigserial PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      anonymous_id text NOT NULL,
      customer_id text NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      method text NOT NULL DEFAULT 'identify',
      confidence text NOT NULL DEFAULT 'high',
      linked_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (workspace_id, anonymous_id)
    );

    CREATE INDEX IF NOT EXISTS idx_identity_links_customer
      ON identity_links(customer_id);

    ALTER TABLE tracking_events
      ADD COLUMN IF NOT EXISTS customer_id text REFERENCES customers(id) ON DELETE SET NULL;

    CREATE INDEX IF NOT EXISTS idx_tracking_events_customer
      ON tracking_events(user_id, customer_id, occurred_at DESC);

    CREATE TABLE IF NOT EXISTS state_rules (
      id text PRIMARY KEY,
      workspace_id text REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      version integer NOT NULL DEFAULT 1,
      priority integer NOT NULL DEFAULT 100,
      description text,
      conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
      outputs jsonb NOT NULL DEFAULT '{}'::jsonb,
      status text NOT NULL DEFAULT 'published',
      is_system boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS customer_states (
      customer_id text PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      current_state text NOT NULL DEFAULT 'new',
      previous_state text,
      journey_stage text NOT NULL DEFAULT 'discovered',
      risk_level text NOT NULL DEFAULT 'none',
      risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
      flags jsonb NOT NULL DEFAULT '{}'::jsonb,
      state_entered_at timestamptz NOT NULL DEFAULT now(),
      rule_version integer NOT NULL DEFAULT 1,
      last_computed_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_customer_states_workspace_risk
      ON customer_states(workspace_id, risk_level);

    CREATE INDEX IF NOT EXISTS idx_customer_states_workspace_stage
      ON customer_states(workspace_id, journey_stage);

    CREATE TABLE IF NOT EXISTS customer_state_history (
      id bigserial PRIMARY KEY,
      customer_id text NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      from_state text,
      to_state text NOT NULL,
      journey_stage text,
      risk_level text,
      risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
      source_event_name text,
      rule_id text,
      occurred_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_customer_state_history_customer
      ON customer_state_history(customer_id, occurred_at DESC);

    CREATE TABLE IF NOT EXISTS segments (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      description text,
      segment_type text NOT NULL DEFAULT 'dynamic',
      definition jsonb NOT NULL DEFAULT '{}'::jsonb,
      status text NOT NULL DEFAULT 'active',
      member_count integer NOT NULL DEFAULT 0,
      is_suggested boolean NOT NULL DEFAULT false,
      last_refreshed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_segments_workspace
      ON segments(workspace_id, status);

    CREATE TABLE IF NOT EXISTS insights (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      description text,
      insight_type text NOT NULL DEFAULT 'issue',
      status text NOT NULL DEFAULT 'needs_review',
      impact text NOT NULL DEFAULT 'medium',
      confidence text NOT NULL DEFAULT 'medium',
      inference_strength text NOT NULL DEFAULT 'descriptive',
      affected_count integer NOT NULL DEFAULT 0,
      metric_name text,
      current_value numeric,
      baseline_value numeric,
      segment_id text REFERENCES segments(id) ON DELETE SET NULL,
      drivers jsonb NOT NULL DEFAULT '[]'::jsonb,
      evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
      reviewer_note text,
      reviewed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_insights_workspace_status
      ON insights(workspace_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS actions (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      description text,
      status text NOT NULL DEFAULT 'todo',
      priority text NOT NULL DEFAULT 'medium',
      source text NOT NULL DEFAULT 'manual',
      insight_id text REFERENCES insights(id) ON DELETE SET NULL,
      customer_id text REFERENCES customers(id) ON DELETE SET NULL,
      owner_email text,
      due_at timestamptz,
      resolution_code text,
      resolution_note text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      resolved_at timestamptz
    );

    CREATE INDEX IF NOT EXISTS idx_actions_workspace_status
      ON actions(workspace_id, status, due_at);

    CREATE TABLE IF NOT EXISTS outcomes (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action_id text NOT NULL REFERENCES actions(id) ON DELETE CASCADE,
      result text NOT NULL DEFAULT 'pending',
      attribution text NOT NULL DEFAULT 'descriptive',
      baseline_metric numeric,
      current_metric numeric,
      observation_window_days integer NOT NULL DEFAULT 7,
      learning_note text,
      measured_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS playbooks (
      id text PRIMARY KEY,
      workspace_id text REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      description text,
      trigger_type text NOT NULL,
      trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      action_template jsonb NOT NULL DEFAULT '{}'::jsonb,
      status text NOT NULL DEFAULT 'active',
      is_system boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_playbooks_workspace
      ON playbooks(workspace_id, status);

    CREATE TABLE IF NOT EXISTS automations (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      playbook_id text REFERENCES playbooks(id) ON DELETE SET NULL,
      name text NOT NULL,
      trigger_type text NOT NULL,
      trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      action_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      guardrails jsonb NOT NULL DEFAULT '{"cooldownHours":24,"maxPerDay":10}'::jsonb,
      status text NOT NULL DEFAULT 'active',
      last_run_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_automations_workspace
      ON automations(workspace_id, status);

    CREATE TABLE IF NOT EXISTS automation_runs (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      automation_id text NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
      trigger_type text NOT NULL,
      trigger_key text NOT NULL,
      status text NOT NULL,
      action_id text REFERENCES actions(id) ON DELETE SET NULL,
      insight_id text REFERENCES insights(id) ON DELETE SET NULL,
      customer_id text REFERENCES customers(id) ON DELETE SET NULL,
      message text,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_automation_runs_workspace
      ON automation_runs(workspace_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS notifications (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_email text NOT NULL,
      notification_type text NOT NULL,
      title text NOT NULL,
      body text,
      link_path text,
      status text NOT NULL DEFAULT 'unread',
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      read_at timestamptz
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_workspace_status
      ON notifications(workspace_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS workspace_settings (
      workspace_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      display_name text,
      timezone text NOT NULL DEFAULT 'UTC',
      retention_days integer NOT NULL DEFAULT 365,
      mask_pii boolean NOT NULL DEFAULT false,
      notify_email text,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS integrations (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source text NOT NULL,
      status text NOT NULL DEFAULT 'not_configured',
      last_sync_at timestamptz,
      last_error text,
      record_count integer NOT NULL DEFAULT 0,
      config jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (workspace_id, source)
    );

    CREATE INDEX IF NOT EXISTS idx_integrations_workspace
      ON integrations(workspace_id, status);

    CREATE TABLE IF NOT EXISTS saved_reports (
      id text PRIMARY KEY,
      workspace_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      report_type text NOT NULL,
      definition jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_saved_reports_workspace
      ON saved_reports(workspace_id, created_at DESC);
  `);

  await seedEventDictionary();
  await seedStateRules();
  await seedSuggestedSegments();
  await seedSystemPlaybooks();
}

async function seedStateRules() {
  const rules = [
    [
      "rule_pause_suppress",
      "Declared pause suppresses risk",
      10,
      '{"traitFlag":"declared_pause"}',
      '{"risk_level":"none","risk_reason":"Declared pause active"}',
    ],
    [
      "rule_completed_suppress",
      "Treatment completed suppresses risk",
      20,
      '{"traitFlag":"treatment_completed"}',
      '{"risk_level":"none","risk_reason":"Treatment completed"}',
    ],
    [
      "rule_dormant",
      "Dormant after 14 days",
      80,
      '{"daysSinceLastSeenGte":14}',
      '{"current_state":"dormant","journey_stage":"dormant","risk_level":"medium","risk_reason":"No activity for 14+ days"}',
    ],
    [
      "rule_at_risk",
      "At risk after 7 days inactive",
      70,
      '{"daysSinceLastSeenGte":7,"minEventCount":3}',
      '{"current_state":"at_risk","journey_stage":"at_risk","risk_level":"high","risk_reason":"Previously active but inactive 7+ days"}',
    ],
    [
      "rule_active",
      "Active in last 24 hours",
      50,
      '{"seenWithinHours":24,"minEventCount":2}',
      '{"current_state":"active","journey_stage":"active","risk_level":"none"}',
    ],
    [
      "rule_identified",
      "Identified customer",
      40,
      '{"hasExternalId":true}',
      '{"current_state":"identified","journey_stage":"identified","risk_level":"low"}',
    ],
    [
      "rule_engaged",
      "Engaged visitor",
      60,
      '{"minEventCount":5}',
      '{"current_state":"engaged","journey_stage":"engaged","risk_level":"low"}',
    ],
  ] as const;

  for (const [id, name, priority, conditions, outputs] of rules) {
    await pool.query(
      `
        INSERT INTO state_rules (id, workspace_id, name, priority, conditions, outputs, is_system, status)
        VALUES ($1, NULL, $2, $3, $4::jsonb, $5::jsonb, true, 'published')
        ON CONFLICT (id) DO NOTHING
      `,
      [id, name, priority, conditions, outputs],
    );
  }
}

async function seedSuggestedSegments() {
  // Suggested segments are created per-workspace on first portal visit via ensureSuggestedSegments
}

async function seedSystemPlaybooks() {
  const playbooks = [
    [
      "pb_insight_triage",
      "Insight triage",
      "Create an action and notify when a high-impact insight needs review.",
      "insight_needs_review",
      '{"minImpact":"high"}',
      '{"actionType":"create_action","notify":true}',
    ],
    [
      "pb_high_risk_outreach",
      "High-risk outreach",
      "Open a customer outreach action when risk becomes high.",
      "customer_high_risk",
      "{}",
      '{"actionType":"create_customer_action","notify":true}',
    ],
    [
      "pb_overdue_reminder",
      "Overdue action reminder",
      "Notify owners when actions pass their due date.",
      "action_overdue",
      "{}",
      '{"actionType":"notify","notify":true}',
    ],
  ] as const;

  for (const [id, name, description, triggerType, triggerConfig, actionTemplate] of playbooks) {
    await pool.query(
      `
        INSERT INTO playbooks (id, workspace_id, name, description, trigger_type, trigger_config, action_template, is_system, status)
        VALUES ($1, NULL, $2, $3, $4, $5::jsonb, $6::jsonb, true, 'active')
        ON CONFLICT (id) DO NOTHING
      `,
      [id, name, description, triggerType, triggerConfig, actionTemplate],
    );
  }
}

async function seedEventDictionary() {
  const systemEvents = [
    ["evt_page_view", "page_view", "page_view", "User viewed a page", '["path"]'],
    ["evt_click", "element_clicked", "click", "User clicked a marked element", '["path"]'],
    ["evt_identify", "identify", "identify", "Anonymous user linked to known identity", '["userId"]'],
    ["evt_custom", "custom", "custom", "Custom product event", "[]"],
  ] as const;

  for (const [id, name, type, description, required] of systemEvents) {
    await pool.query(
      `
        INSERT INTO event_dictionary (id, workspace_id, event_name, event_type, description, required_properties, is_system)
        VALUES ($1, NULL, $2, $3, $4, $5::jsonb, true)
        ON CONFLICT (id) DO NOTHING
      `,
      [id, name, type, description, required],
    );
  }
}
