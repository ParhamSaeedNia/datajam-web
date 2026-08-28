import { ingestEvent, type IngestEventInput } from "../../../../lib/ingest";
import { validateApiKey } from "../../../../lib/api-key";

interface TrackingEvent {
  anonymousId?: string;
  sessionId?: string;
  eventName?: string;
  eventType?: "page_view" | "click" | "custom" | "identify";
  path?: string;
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

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

export async function POST(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return withCors(context);
  }

  const payload = await request.json();
  const events = normalizePayload(payload);
  if (events.length === 0) {
    return Response.json({ ok: false, error: "No events provided" }, { status: 400 });
  }

  const accepted: Array<{ customerId: string }> = [];
  for (const event of events) {
    const normalized = normalizeEvent(event);
    if (!normalized) {
      return Response.json({ ok: false, error: "Tracking event is missing required fields" }, { status: 400 });
    }

    const result = await ingestEvent({
      workspaceId: context.userId,
      apiKeyId: context.apiKeyId,
      ...normalized,
    });
    accepted.push(result);
  }

  return Response.json({ ok: true, accepted: accepted.length, customers: accepted }, { headers: corsHeaders() });
}

function normalizeEvent(event: TrackingEvent): Omit<IngestEventInput, "workspaceId" | "apiKeyId"> | null {
  if (!event.anonymousId || !event.sessionId || !event.eventName || !event.eventType) {
    return null;
  }

  const userId = event.userId ?? (event.properties?.userId as string | undefined);
  if (event.eventType === "identify" && !userId) {
    return null;
  }

  if (event.eventType !== "identify" && !event.path) {
    return null;
  }

  return {
    anonymousId: event.anonymousId,
    sessionId: event.sessionId,
    eventName: event.eventName,
    eventType: event.eventType,
    path: event.path ?? "/",
    url: event.url,
    title: event.title,
    referrer: event.referrer,
    source: event.source,
    medium: event.medium,
    campaign: event.campaign,
    properties: event.properties,
    userAgent: event.userAgent,
    language: event.language,
    screenWidth: event.screenWidth,
    screenHeight: event.screenHeight,
    occurredAt: event.occurredAt,
    userId,
    email: event.email,
    name: event.name,
  };
}

function normalizePayload(payload: unknown): TrackingEvent[] {
  const value = payload as { events?: unknown[]; event?: unknown };
  const events = Array.isArray(value.events)
    ? value.events
    : Array.isArray(payload)
      ? payload
      : value.event
        ? [value.event]
        : [payload];
  return events.map((event) => event as TrackingEvent);
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function withCors(response: Response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders())) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
