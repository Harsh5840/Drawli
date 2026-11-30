import { Pool } from "pg";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS app_users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT,
    google_id TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS app_rooms (
    id SERIAL PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    creator_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS app_shapes (
    room_id INTEGER NOT NULL REFERENCES app_rooms(id) ON DELETE CASCADE,
    shape_id TEXT NOT NULL,
    seq BIGSERIAL,
    data JSONB NOT NULL,
    PRIMARY KEY (room_id, shape_id)
  );
`;

// Shared across the custom server and Next route handlers, which load modules separately.
const store = globalThis as unknown as { drawliDb?: Promise<Pool> };

export function db(): Promise<Pool> {
  if (!store.drawliDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) return Promise.reject(new Error("DATABASE_URL is not set"));
    const pool = new Pool({ connectionString });
    pool.on("error", (error) => console.error("Postgres pool error", error));
    store.drawliDb = pool.query(SCHEMA).then(() => pool);
    store.drawliDb.catch(() => {
      store.drawliDb = undefined;
      void pool.end();
    });
  }
  return store.drawliDb;
}

export async function closeDb(): Promise<void> {
  const pool = store.drawliDb;
  store.drawliDb = undefined;
  if (pool) await (await pool).end();
}
