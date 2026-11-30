import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { googleConfig, STATE_COOKIE } from "@/lib/google";
import { cookieOptions } from "@/lib/http";

export async function GET(request: Request) {
  const google = googleConfig(request);
  if (!google.enabled) return NextResponse.redirect(`${google.base}/signin?error=google-unavailable`);
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: google.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
  }).toString();
  const response = NextResponse.redirect(url);
  response.cookies.set(STATE_COOKIE, state, cookieOptions(request, 600));
  return response;
}
