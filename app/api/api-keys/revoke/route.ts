import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../lib/auth";
import { query } from "../../../../lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/portal", request.url), 303);
  }

  const formData = await request.formData();
  const id = String(formData.get("id") ?? "");
  if (id) {
    await query("UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND user_id = $2", [
      id,
      user.id,
    ]);
  }

  return NextResponse.redirect(new URL("/portal", request.url), 303);
}
