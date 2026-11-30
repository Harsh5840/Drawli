import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleConfig, STATE_COOKIE } from "@/lib/google";
import { startSession } from "@/lib/http";
import { findOrCreateGoogleUser } from "@/lib/users";

export async function GET(request: Request) {
  const google = googleConfig(request);
  const failed = () => NextResponse.redirect(`${google.base}/signin?error=google-failed`);
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const expected = (await cookies()).get(STATE_COOKIE)?.value;
  if (!google.enabled || !code || !expected || params.get("state") !== expected) return failed();

  try {
    const token = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: google.redirectUri,
        grant_type: "authorization_code",
      }),
    }).then((r) => r.json());
    const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    }).then((r) => r.json());
    if (!profile.sub || !profile.email || !profile.email_verified) return failed();

    const user = await findOrCreateGoogleUser({ id: profile.sub, email: profile.email, name: profile.name });
    const response = await startSession(request, NextResponse.redirect(`${google.base}/auth/callback`), user);
    response.cookies.delete(STATE_COOKIE);
    return response;
  } catch (error) {
    console.error("Google sign-in failed", error);
    return failed();
  }
}
