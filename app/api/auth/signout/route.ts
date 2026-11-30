import { NextResponse } from "next/server";
import { cookieOptions } from "@/lib/http";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(request, 0));
  return response;
}
