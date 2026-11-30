import bcrypt from "bcryptjs";
import { db } from "./db";
import type { SessionUser } from "./session";
import { HttpError } from "./errors";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;
// bcrypt only reads the first 72 bytes.
const MAX_PASSWORD_BYTES = 72;
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeEmail(value: unknown): string {
  return text(value).toLowerCase();
}

export async function createUser(input: { name?: unknown; email?: unknown; password?: unknown }): Promise<SessionUser> {
  const name = text(input.name);
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (!name || name.length > 60) throw new HttpError(400, "Enter a name of up to 60 characters");
  if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, "Enter a valid email address");
  if (password.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) throw new HttpError(400, "Password is too long");

  const hash = await bcrypt.hash(password, 10);
  const pool = await db();
  const { rows } = await pool.query(
    `INSERT INTO app_users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name`,
    [email, name, hash],
  );
  if (!rows[0]) throw new HttpError(409, "An account with this email already exists");
  return rows[0];
}

export async function authenticate(input: { email?: unknown; password?: unknown }): Promise<SessionUser> {
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const pool = await db();
  const { rows } = await pool.query("SELECT id, email, name, password_hash FROM app_users WHERE email = $1", [email]);
  const user = rows[0];
  // Always run bcrypt so response time does not reveal whether the email exists.
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user?.password_hash || !ok) throw new HttpError(401, "Invalid email or password");
  return { id: user.id, email: user.email, name: user.name };
}

export async function findOrCreateGoogleUser(profile: { id: string; email: string; name: string }): Promise<SessionUser> {
  const pool = await db();
  const known = await pool.query("SELECT id, email, name FROM app_users WHERE google_id = $1", [profile.id]);
  if (known.rows[0]) return known.rows[0];
  // Email sign-up is not verified, so drop any password when Google proves ownership of the address.
  const { rows } = await pool.query(
    `INSERT INTO app_users (email, name, google_id) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET google_id = EXCLUDED.google_id, password_hash = NULL
     RETURNING id, email, name`,
    [normalizeEmail(profile.email), profile.name || profile.email, profile.id],
  );
  return rows[0];
}
