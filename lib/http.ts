import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { HttpError } from "./errors";
import { SESSION_COOKIE, SESSION_SECONDS, signSession, verifySession, type SessionUser } from "./session";

export async function currentUser(): Promise<SessionUser | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

export function cookieOptions(request: Request, maxAge: number) {
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return { httpOnly: true, sameSite: "lax" as const, secure: proto.startsWith("https"), path: "/", maxAge };
}

export async function startSession(request: Request, response: NextResponse, user: SessionUser) {
  response.cookies.set(SESSION_COOKIE, await signSession(user), cookieOptions(request, SESSION_SECONDS));
  return response;
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  // Requiring JSON blocks cross-site form posts.
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Expected application/json");
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw new HttpError(400, "Invalid request body");
  return body as Record<string, unknown>;
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(error);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}
