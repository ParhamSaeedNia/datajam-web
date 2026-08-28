import { identifyCustomer } from "../../../../lib/customers";
import { ingestEvent } from "../../../../lib/ingest";
import { validateApiKey } from "../../../../lib/api-key";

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

  const body = (await request.json()) as {
    anonymousId?: string;
    sessionId?: string;
    userId?: string;
    email?: string;
    name?: string;
    traits?: Record<string, unknown>;
    path?: string;
  };

  if (!body.anonymousId || !body.userId) {
    return Response.json({ ok: false, error: "anonymousId and userId are required" }, { status: 400 });
  }

  const customerId = await identifyCustomer({
    workspaceId: context.userId,
    anonymousId: body.anonymousId,
    externalId: body.userId,
    email: body.email,
    name: body.name,
    traits: body.traits,
  });

  await ingestEvent({
    workspaceId: context.userId,
    apiKeyId: context.apiKeyId,
    anonymousId: body.anonymousId,
    sessionId: body.sessionId ?? body.anonymousId,
    eventName: "identify",
    eventType: "identify",
    path: body.path ?? "/",
    userId: body.userId,
    email: body.email,
    name: body.name,
    properties: body.traits,
  });

  return Response.json({ ok: true, customerId }, { headers: corsHeaders() });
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
