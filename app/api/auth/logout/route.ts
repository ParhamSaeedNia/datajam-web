import { NextResponse } from "next/server";
import { deleteSession, SESSION_COOKIE } from "../../../../lib/auth";

export async function POST(request: Request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) {
    await deleteSession(token);
  }

  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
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
