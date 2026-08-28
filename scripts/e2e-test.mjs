import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgresql://localhost:5432/datajam" });

function createId(prefix) {
  return `${prefix}_${randomUUID()}`;
}

function createSecret(prefix) {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

const results = [];
function pass(name, detail = "") {
  results.push({ name, ok: true, detail });
  console.log(`✓ ${name}${detail ? ` — ${detail}` : ""}`);
}
function fail(name, detail = "") {
  results.push({ name, ok: false, detail });
  console.error(`✗ ${name}${detail ? ` — ${detail}` : ""}`);
}

async function request(path, options = {}) {
  const url = `${BASE}${path}`;
  const res = await fetch(url, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json, headers: res.headers, ok: res.ok };
}

async function ensureSchema() {
  const res = await fetch(`${BASE}/api/v1/me`, { headers: { authorization: "Bearer invalid" } });
  return res.status;
}

async function setupTestUser() {
  const userId = createId("usr");
  const email = `e2e-${Date.now()}@datajam.test`;
  await pool.query(
    `INSERT INTO users (id, google_sub, email, name) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [userId, `google_${userId}`, email, "E2E Tester"],
  );
  const user = await pool.query("SELECT id, email FROM users WHERE email = $1", [email]);
  const uid = user.rows[0].id;

  const apiKey = createSecret("dj_live");
  const keyId = createId("key");
  await pool.query(
    `INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash)
     VALUES ($1, $2, $3, $4, $5)`,
    [keyId, uid, "E2E test key", apiKey.slice(0, 14), sha256(apiKey)],
  );

  const sessionToken = createSecret("djs");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
    [sha256(sessionToken), uid, expiresAt],
  );

  return { userId: uid, email, apiKey, sessionToken };
}

async function testPublicPages() {
  for (const path of ["/", "/docs"]) {
    const res = await request(path);
    if (res.status === 200 && res.text.includes("DataJam")) {
      pass(`GET ${path}`, `status ${res.status}`);
    } else {
      fail(`GET ${path}`, `status ${res.status}`);
    }
  }
}

async function testPortalPages(sessionToken) {
  const cookie = `datajam_session=${sessionToken}`;
  const pages = [
    "/portal",
    "/portal/command-center",
    "/portal/insights",
    "/portal/actions",
    "/portal/automations",
    "/portal/playbooks",
    "/portal/notifications",
    "/portal/journey",
    "/portal/customers",
    "/portal/segments",
    "/portal/reports",
    "/portal/data-health",
    "/portal/integrations",
    "/portal/settings",
  ];

  for (const path of pages) {
    const res = await request(path, { headers: { cookie } });
    if (res.status === 200) {
      pass(`GET ${path}`, "authenticated");
    } else {
      fail(`GET ${path}`, `status ${res.status}`);
    }
  }
}

async function testApiAuth(apiKey) {
  const noAuth = await request("/api/v1/me");
  if (noAuth.status === 401) pass("API auth required", "/api/v1/me returns 401");
  else fail("API auth required", `status ${noAuth.status}`);

  const me = await request("/api/v1/me", {
    headers: { authorization: `Bearer ${apiKey}` },
  });
  if (me.status === 200 && me.json?.ok) pass("GET /api/v1/me", me.json.user?.email ?? "ok");
  else fail("GET /api/v1/me", `status ${me.status} ${me.text.slice(0, 120)}`);
}

async function testEventIngestion(apiKey) {
  const anonId = `anon_${randomUUID()}`;
  const sessionId = `sess_${randomUUID()}`;
  const events = [];

  for (let i = 0; i < 8; i++) {
    events.push({
      anonymousId: anonId,
      sessionId,
      eventName: "page_view",
      eventType: "page_view",
      path: i % 2 === 0 ? "/pricing" : "/docs",
      source: i % 3 === 0 ? "google" : "direct",
      medium: "organic",
      occurredAt: new Date(Date.now() - i * 3600000).toISOString(),
    });
  }

  events.push({
    anonymousId: anonId,
    sessionId,
    eventName: "element_clicked",
    eventType: "click",
    path: "/pricing",
    properties: { button: "signup" },
  });

  const ingest = await request("/api/v1/events", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ events }),
  });

  if (ingest.status === 200 && ingest.json?.accepted >= 1) {
    pass("POST /api/v1/events", `${ingest.json.accepted} events accepted`);
  } else {
    fail("POST /api/v1/events", `status ${ingest.status} ${ingest.text.slice(0, 200)}`);
    return null;
  }

  const identify = await request("/api/v1/identify", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      anonymousId: anonId,
      sessionId,
      userId: "e2e_user_001",
      email: "e2e-user@example.com",
      name: "E2E User",
      traits: { plan: "pro" },
    }),
  });

  if (identify.status === 200 && identify.json?.ok) {
    pass("POST /api/v1/identify", `customer ${identify.json.customerId ?? "ok"}`);
    return identify.json.customerId ?? null;
  }

  fail("POST /api/v1/identify", `status ${identify.status} ${identify.text.slice(0, 200)}`);
  return null;
}

async function testStripeSync(apiKey) {
  const start = await request("/api/v1/sync-runs", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ source: "stripe", mode: "incremental" }),
  });

  if (start.status === 200 && start.json?.runId) {
    pass("POST /api/v1/sync-runs", `run ${start.json.runId}`);
    const runId = start.json.runId;

    const complete = await request("/api/v1/sync-runs", {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ runId, status: "completed" }),
    });
    if (complete.status === 200) pass("PATCH /api/v1/sync-runs", "completed");
    else fail("PATCH /api/v1/sync-runs", `status ${complete.status}`);
  } else {
    fail("POST /api/v1/sync-runs", `status ${start.status}`);
  }

  const record = await request("/api/v1/normalized-records", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      source: "stripe",
      resource: "customers",
      stripeId: "cus_e2e_001",
      data: { email: "stripe@example.com", name: "Stripe Customer" },
      rawObjectStripeId: "cus_e2e_001",
    }),
  });
  if (record.status === 200) pass("POST /api/v1/normalized-records", "stripe record");
  else fail("POST /api/v1/normalized-records", `status ${record.status} ${record.text.slice(0, 120)}`);

  const raw = await request("/api/v1/raw-objects", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      source: "stripe",
      resource: "customers",
      stripeId: "cus_e2e_001",
      payload: { id: "cus_e2e_001", email: "stripe@example.com" },
    }),
  });
  if (raw.status === 200) pass("POST /api/v1/raw-objects", "stripe raw object");
  else fail("POST /api/v1/raw-objects", `status ${raw.status} ${raw.text.slice(0, 120)}`);
}

async function testWorkflows(sessionToken, userId, apiKey) {
  const cookie = `datajam_session=${sessionToken}`;

  // Settings via direct DB/lib (server actions require Next.js action protocol in HTTP)
  await pool.query(
    `INSERT INTO workspace_settings (workspace_id, display_name, timezone, retention_days, notify_email)
     VALUES ($1, $2, 'UTC', 180, $3)
     ON CONFLICT (workspace_id) DO UPDATE
     SET display_name = EXCLUDED.display_name, retention_days = EXCLUDED.retention_days, notify_email = EXCLUDED.notify_email, updated_at = now()`,
    [userId, "E2E Workspace", "e2e-notify@datajam.test"],
  );
  const settingsPage = await request("/portal/settings", { headers: { cookie } });
  if (settingsPage.status === 200 && settingsPage.text.includes("E2E Workspace")) {
    pass("Settings persisted", "display name visible");
  } else {
    fail("Settings persisted", "display name not found");
  }

  // Saved report via direct insert of explore snapshot
  const exploreRes = await request("/portal/reports", { headers: { cookie } });
  if (exploreRes.status === 200 && exploreRes.text.includes("Events (14 days)")) {
    pass("Reports explore renders", "chart section present");
  } else {
    fail("Reports explore renders", `status ${exploreRes.status}`);
  }

  const reportId = `rpt_${randomUUID()}`;
  await pool.query(
    `INSERT INTO saved_reports (id, workspace_id, name, report_type, definition)
     VALUES ($1, $2, $3, 'explore_snapshot', $4::jsonb)`,
    [
      reportId,
      userId,
      "E2E Snapshot",
      JSON.stringify({ funnel: { events: 10, customers: 1, identified: 1, insights: 1, actions: 0, resolvedActions: 0 }, topEvents: [], topSources: [], eventsByDay: [], customerGrowth: [] }),
    ],
  );
  const detail = await request(`/portal/reports/${reportId}`, { headers: { cookie } });
  if (detail.status === 200 && detail.text.includes("E2E Snapshot")) {
    pass("GET saved report detail", reportId);
  } else {
    fail("GET saved report detail", `status ${detail.status}`);
  }

  // Insight confirm + create action via server-side simulation
  const insight = await pool.query(
    "SELECT id FROM insights WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 1",
    [userId],
  );
  if (insight.rows[0]?.id) {
    const insightPage = await request(`/portal/insights/${insight.rows[0].id}`, { headers: { cookie } });
    const hasReview =
      insightPage.text.includes("Review") ||
      insightPage.text.includes("Create action") ||
      insightPage.text.includes("Related actions");
    if (insightPage.status === 200 && hasReview) {
      pass("Insight detail workflow UI", insight.rows[0].id);
    } else {
      fail("Insight detail workflow UI", "missing review/action controls");
    }
  }

  // Integrations show connected SDK after events
  const integrations = await request("/portal/integrations", { headers: { cookie } });
  if (integrations.status === 200 && integrations.text.includes("SDK event tracking")) {
    pass("Integrations SDK status", "listed");
  } else {
    fail("Integrations SDK status", "not found");
  }

  // Data health score renders
  const health = await request("/portal/data-health", { headers: { cookie } });
  if (health.status === 200 && health.text.includes("Overall health score")) {
    pass("Data health score UI", "rendered");
  } else {
    fail("Data health score UI", `status ${health.status}`);
  }

  // Checkpoints API (PUT)
  const checkpoint = await request("/api/v1/checkpoints", {
    method: "PUT",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      resource: "customers",
      lastCursor: "cus_test",
      lastCreated: 1700000000,
      lastUpdated: 1700000001,
    }),
  });
  if (checkpoint.status === 200) pass("PUT /api/v1/checkpoints", "ok");
  else fail("PUT /api/v1/checkpoints", `status ${checkpoint.status} ${checkpoint.text.slice(0, 100)}`);

  const checkpointGet = await request("/api/v1/checkpoints?resource=customers", {
    headers: { authorization: `Bearer ${apiKey}` },
  });
  if (checkpointGet.status === 200 && checkpointGet.json?.checkpoint?.lastCursor === "cus_test") {
    pass("GET /api/v1/checkpoints", "round-trip ok");
  } else {
    fail("GET /api/v1/checkpoints", `status ${checkpointGet.status}`);
  }

  // Invalid event payload
  const badEvent = await request("/api/v1/events", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ events: [{ eventName: "broken" }] }),
  });
  if (badEvent.status === 400) pass("Invalid events rejected", "400");
  else fail("Invalid events rejected", `status ${badEvent.status}`);

  // Invalid API key
  const badKey = await request("/api/v1/me", {
    headers: { authorization: "Bearer dj_live_invalid_key" },
  });
  if (badKey.status === 401) pass("Invalid API key rejected", "401");
  else fail("Invalid API key rejected", `status ${badKey.status}`);
}

async function testDetailPages(sessionToken, userId) {
  const cookie = `datajam_session=${sessionToken}`;

  const customer = await pool.query(
    "SELECT id FROM customers WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 1",
    [userId],
  );
  const insight = await pool.query(
    "SELECT id FROM insights WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 1",
    [userId],
  );
  const automation = await pool.query(
    "SELECT id FROM automations WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 1",
    [userId],
  );

  const detailPaths = [];
  if (customer.rows[0]?.id) detailPaths.push(`/portal/customers/${customer.rows[0].id}`);
  if (insight.rows[0]?.id) detailPaths.push(`/portal/insights/${insight.rows[0].id}`);
  if (automation.rows[0]?.id) detailPaths.push(`/portal/automations`);

  for (const path of detailPaths) {
    const res = await request(path, { headers: { cookie } });
    if (res.status === 200) pass(`GET ${path}`, "detail page");
    else fail(`GET ${path}`, `status ${res.status}`);
  }
}

async function testUnauthenticatedAccess() {
  const portal = await request("/portal/command-center");
  if (portal.status === 200 && portal.text.includes("Continue with Google")) {
    pass("Unauthenticated /portal/command-center", "shows sign-in");
  } else if (portal.status === 307 || portal.status === 302) {
    pass("Unauthenticated /portal/command-center", `redirect ${portal.status}`);
  } else {
    fail("Unauthenticated /portal/command-center", `status ${portal.status}`);
  }
}

async function testCorsPreflight() {
  const res = await fetch(`${BASE}/api/v1/events`, { method: "OPTIONS" });
  if (res.status === 204) pass("OPTIONS /api/v1/events", "CORS preflight");
  else fail("OPTIONS /api/v1/events", `status ${res.status}`);
}

async function testDatabaseCounts(userId) {
  const checks = [
    ["tracking_events", "SELECT COUNT(*)::int AS c FROM tracking_events WHERE user_id = $1"],
    ["customers", "SELECT COUNT(*)::int AS c FROM customers WHERE workspace_id = $1"],
    ["customer_states", "SELECT COUNT(*)::int AS c FROM customer_states WHERE workspace_id = $1"],
    ["insights", "SELECT COUNT(*)::int AS c FROM insights WHERE workspace_id = $1"],
    ["automations", "SELECT COUNT(*)::int AS c FROM automations WHERE workspace_id = $1"],
    ["integrations", "SELECT COUNT(*)::int AS c FROM integrations WHERE workspace_id = $1"],
    ["notifications", "SELECT COUNT(*)::int AS c FROM notifications WHERE workspace_id = $1"],
    ["saved_reports", "SELECT COUNT(*)::int AS c FROM saved_reports WHERE workspace_id = $1"],
  ];

  for (const [table, sql] of checks) {
    try {
      const res = await pool.query(sql, [userId]);
      pass(`DB ${table}`, `${res.rows[0].c} rows`);
    } catch (error) {
      fail(`DB ${table}`, error.message);
    }
  }
}

async function testPortalContent(sessionToken) {
  const cookie = `datajam_session=${sessionToken}`;
  const checks = [
    ["/portal/command-center", "Command Center"],
    ["/portal/insights", "Insights"],
    ["/portal/customers", "Customers"],
    ["/portal/reports", "Reports"],
    ["/portal/data-health", "Data Health"],
    ["/portal/integrations", "Integrations"],
  ];

  for (const [path, needle] of checks) {
    const res = await request(path, { headers: { cookie } });
    if (res.status === 200 && res.text.includes(needle)) {
      pass(`Portal content ${path}`, `contains "${needle}"`);
    } else {
      fail(`Portal content ${path}`, `missing "${needle}" or status ${res.status}`);
    }
  }
}

async function main() {
  console.log(`\nDataJam E2E test against ${BASE}\n`);

  try {
    await ensureSchema();
    pass("Schema bootstrap", "via API touch");
  } catch (error) {
    fail("Schema bootstrap", error.message);
  }

  const ctx = await setupTestUser();
  console.log(`\nTest user: ${ctx.email}\n`);

  await testPublicPages();
  await testApiAuth(ctx.apiKey);
  await testEventIngestion(ctx.apiKey);
  await testStripeSync(ctx.apiKey);

  // Hit portal pages to trigger server-side generators
  await testPortalPages(ctx.sessionToken);
  await testPortalContent(ctx.sessionToken);
  await testDetailPages(ctx.sessionToken, ctx.userId);
  await testWorkflows(ctx.sessionToken, ctx.userId, ctx.apiKey);
  await testUnauthenticatedAccess();
  await testCorsPreflight();
  await testDatabaseCounts(ctx.userId);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${"=".repeat(50)}`);
  console.log(`Results: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log("\nFailures:");
    for (const item of failed) {
      console.log(`  - ${item.name}: ${item.detail}`);
    }
    process.exit(1);
  }
  console.log("All tests passed.\n");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
