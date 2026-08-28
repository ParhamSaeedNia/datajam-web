import { validateApiKey } from "../../../../lib/api-key";

export async function GET(request: Request) {
  const context = await validateApiKey(request);
  if (context instanceof Response) {
    return context;
  }
  return Response.json({ ok: true, userId: context.userId });
}
