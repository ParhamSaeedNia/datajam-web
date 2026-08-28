import {
  getOrCreateAnonymousCustomer,
  identifyCustomer,
  touchCustomerFromEvent,
} from "./customers";
import { query } from "./db";
import { processCustomerRiskAutomations } from "./automations";
import { recomputeCustomerState } from "./state-engine";

export interface IngestEventInput {
  workspaceId: string;
  apiKeyId: string;
  anonymousId: string;
  sessionId: string;
  eventName: string;
  eventType: "page_view" | "click" | "custom" | "identify";
  path: string;
  url?: string;
  title?: string;
  referrer?: string;
  source?: string | null;
  medium?: string | null;
  campaign?: string | null;
  properties?: Record<string, unknown>;
  userAgent?: string;
  language?: string;
  screenWidth?: number;
  screenHeight?: number;
  occurredAt?: string;
  userId?: string;
  email?: string;
  name?: string;
}

export async function ingestEvent(input: IngestEventInput) {
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  let customerId: string;

  if (input.eventType === "identify" || input.userId) {
    const externalId = input.userId ?? String(input.properties?.userId ?? "");
    if (!externalId) {
      throw new Error("identify events require userId");
    }
    customerId = await identifyCustomer({
      workspaceId: input.workspaceId,
      anonymousId: input.anonymousId,
      externalId,
      email: input.email ?? (input.properties?.email as string | undefined),
      name: input.name ?? (input.properties?.name as string | undefined),
      traits: input.properties,
    });
  } else {
    customerId = await getOrCreateAnonymousCustomer(input.workspaceId, input.anonymousId);
  }

  await query(
    `
      INSERT INTO tracking_events (
        user_id, api_key_id, customer_id, anonymous_id, session_id, event_name, event_type,
        path, url, title, referrer, source, medium, campaign, properties,
        user_agent, language, screen_width, screen_height, occurred_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18, $19, $20)
    `,
    [
      input.workspaceId,
      input.apiKeyId,
      customerId,
      input.anonymousId,
      input.sessionId,
      input.eventName,
      input.eventType,
      input.path,
      input.url ?? null,
      input.title ?? null,
      input.referrer ?? null,
      input.source ?? null,
      input.medium ?? null,
      input.campaign ?? null,
      JSON.stringify(input.properties ?? {}),
      input.userAgent ?? null,
      input.language ?? null,
      input.screenWidth ?? null,
      input.screenHeight ?? null,
      occurredAt,
    ],
  );

  if (input.eventType !== "identify") {
    await touchCustomerFromEvent({
      workspaceId: input.workspaceId,
      customerId,
      sessionId: input.sessionId,
      path: input.path,
      eventName: input.eventName,
      occurredAt,
    });
  }

  const stateResult = await recomputeCustomerState({
    workspaceId: input.workspaceId,
    customerId,
    sourceEventName: input.eventName,
  });

  if (stateResult?.currentRisk === "high" && stateResult.previousRisk !== "high") {
    const owner = await query<{ email: string }>(
      "SELECT email FROM users WHERE id = $1 LIMIT 1",
      [input.workspaceId],
    );
    const customer = await query<{ display_name: string }>(
      `
        SELECT COALESCE(name, external_id, LEFT(primary_anonymous_id, 12), id) AS display_name
        FROM customers
        WHERE id = $1
        LIMIT 1
      `,
      [customerId],
    );
    const ownerEmail = owner.rows[0]?.email;
    if (ownerEmail) {
      await processCustomerRiskAutomations({
        workspaceId: input.workspaceId,
        ownerEmail,
        customerId,
        displayName: customer.rows[0]?.display_name ?? customerId,
        previousRisk: stateResult.previousRisk,
        currentRisk: stateResult.currentRisk,
      });
    }
  }

  return { customerId };
}
