import { NextResponse } from "next/server";
import { ensureDefaultApiKey } from "../../../../../lib/api-key";
import { createSession, setSessionCookie, upsertGoogleUser } from "../../../../../lib/auth";

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = readCookie(request, "datajam_oauth_state");

  if (!code || !state || state !== expectedState) {
    return Response.json({ error: "Invalid OAuth callback" }, { status: 400 });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return Response.json({ error: "Missing Google OAuth credentials" }, { status: 500 });
  }

  const redirectUri = new URL("/api/auth/google/callback", url.origin).toString();
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  });
  const tokenJson = (await tokenResponse.json()) as GoogleTokenResponse;
  if (!tokenResponse.ok || !tokenJson.access_token) {
    return Response.json({ error: tokenJson.error ?? "Google token exchange failed" }, { status: 400 });
  }

  const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const googleUser = (await userResponse.json()) as GoogleUserInfo;
  if (!userResponse.ok || !googleUser.sub || !googleUser.email) {
    return Response.json({ error: "Failed to read Google profile" }, { status: 400 });
  }

  const userId = await upsertGoogleUser({
    googleSub: googleUser.sub,
    email: googleUser.email,
    name: googleUser.name,
    avatarUrl: googleUser.picture,
  });

  const newKey = await ensureDefaultApiKey(userId);
  const session = await createSession(userId);
  const response = NextResponse.redirect(new URL("/portal", url.origin), 303);
  setSessionCookie(response, session.token, session.expiresAt);
  if (newKey) {
    response.cookies.set("datajam_new_key", newKey.key, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 300,
    });
  }
  response.cookies.delete("datajam_oauth_state");
  return response;
}

function readCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  return cookie
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
