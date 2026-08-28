import { NextResponse } from "next/server";
import { createApiKey } from "../../../lib/api-key";
import { getCurrentUser } from "../../../lib/auth";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/portal", request.url), 303);
  }

  const formData = await request.formData();
  const name = String(formData.get("name") ?? "Default key");
  const apiKey = await createApiKey(user.id, name);

  const response = NextResponse.redirect(new URL("/portal", request.url), 303);
  response.cookies.set("datajam_new_key", apiKey.key, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60,
  });
  return response;
}
