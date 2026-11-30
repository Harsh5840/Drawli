import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "drawli_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;

export interface SessionUser {
  id: number;
  email: string;
  name: string;
}

function secret(): Uint8Array {
  const value = process.env.JWT_SECRET;
  if (value && value.length >= 16) return new TextEncoder().encode(value);
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set to at least 16 characters");
  }
  return new TextEncoder().encode("drawli-development-only-secret");
}

export function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const key = secret();
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return { id: Number(payload.sub), email: String(payload.email), name: String(payload.name) };
  } catch {
    return null;
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}
