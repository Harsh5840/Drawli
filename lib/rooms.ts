import { randomBytes } from "node:crypto";
import { db } from "./db";
import { HttpError } from "./errors";
import type { Shape } from "./shapes";

export interface Room {
  id: number;
  slug: string;
  name: string;
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

/** A named room can be joined by typing its name. An unnamed room gets an unguessable link. */
export async function createRoom(creatorId: number, name?: unknown): Promise<Room> {
  const label = typeof name === "string" ? name.trim().slice(0, 60) : "";
  const slug = label ? slugify(label) : randomBytes(9).toString("hex");
  if (!slug || slug === "new") throw new HttpError(400, "Choose a different room name");
  const pool = await db();
  const { rows } = await pool.query(
    `INSERT INTO app_rooms (slug, name, creator_id) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id, slug, name`,
    [slug, label || "Live session", creatorId],
  );
  if (!rows[0]) throw new HttpError(409, "A room with this name already exists");
  return rows[0];
}

export async function findRoom(slug: string): Promise<Room | null> {
  const pool = await db();
  const { rows } = await pool.query("SELECT id, slug, name FROM app_rooms WHERE slug = $1", [slugify(slug)]);
  return rows[0] ?? null;
}

export const shapeStore = {
  async load(roomId: number): Promise<Shape[]> {
    const pool = await db();
    const { rows } = await pool.query("SELECT data FROM app_shapes WHERE room_id = $1 ORDER BY seq", [roomId]);
    return rows.map((row) => row.data as Shape);
  },
  async add(roomId: number, shape: Shape): Promise<void> {
    const pool = await db();
    await pool.query(
      `INSERT INTO app_shapes (room_id, shape_id, data) VALUES ($1, $2, $3)
       ON CONFLICT (room_id, shape_id) DO UPDATE SET data = EXCLUDED.data`,
      [roomId, shape.id, JSON.stringify(shape)],
    );
  },
  async remove(roomId: number, shapeId: string): Promise<void> {
    const pool = await db();
    await pool.query("DELETE FROM app_shapes WHERE room_id = $1 AND shape_id = $2", [roomId, shapeId]);
  },
};
