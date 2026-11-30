import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { closeDb, db } from "@/lib/db";
import type { ClientMessage, ServerMessage } from "@/lib/protocol";
import { attachRealtime } from "@/lib/realtime";
import { createRoom, findRoom, shapeStore } from "@/lib/rooms";
import { SESSION_COOKIE, signSession, verifySession } from "@/lib/session";
import type { Shape } from "@/lib/shapes";
import { authenticate, createUser } from "@/lib/users";

const url = process.env.TEST_DATABASE_URL;
const shape: Shape = { id: "s1", type: "rect", x: 1, y: 2, width: 3, height: 4, strokeColor: "#ffffff", strokeWidth: 2, fillColor: "transparent" };

function client(port: number, room: string, cookie?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=${room}`, cookie ? { headers: { cookie } } : {});
  const inbox: ServerMessage[] = [];
  const waiting: (() => void)[] = [];
  ws.on("message", (raw) => {
    inbox.push(JSON.parse(raw.toString()));
    waiting.splice(0).forEach((wake) => wake());
  });
  async function next<T extends ServerMessage["type"]>(type: T) {
    for (;;) {
      const i = inbox.findIndex((m) => m.type === type);
      if (i >= 0) return inbox.splice(i, 1)[0] as Extract<ServerMessage, { type: T }>;
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
  }
  const send = (message: ClientMessage) => ws.send(JSON.stringify(message));
  return { ws, next, send };
}

describe.skipIf(!url)("accounts and collaboration (needs TEST_DATABASE_URL)", () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    await (await db()).query("TRUNCATE app_users, app_rooms, app_shapes RESTART IDENTITY CASCADE");
    server = createServer();
    attachRealtime(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    server?.closeAllConnections();
    server?.close();
    await closeDb();
  });

  it("registers and signs in with email and password", async () => {
    const user = await createUser({ name: "Asha", email: " Asha@Example.test ", password: "password-1" });
    expect(user.email).toBe("asha@example.test");
    await expect(createUser({ name: "B", email: "asha@example.test", password: "password-2" })).rejects.toMatchObject({ status: 409 });
    await expect(createUser({ name: "B", email: "nope", password: "password-2" })).rejects.toMatchObject({ status: 400 });
    await expect(authenticate({ email: "asha@example.test", password: "wrong-pass" })).rejects.toMatchObject({ status: 401 });
    const session = await signSession(await authenticate({ email: "ASHA@example.test", password: "password-1" }));
    expect(await verifySession(session)).toMatchObject({ name: "Asha" });
    expect(await verifySession(session + "x")).toBeNull();
  });

  it("syncs shapes, cursors, erasing and call signals between two users", async () => {
    const user = await createUser({ name: "Ravi", email: "ravi@example.test", password: "password-1" });
    const room = await createRoom(user.id, "Design Review");
    expect(room.slug).toBe("design-review");
    expect((await findRoom("design-review"))?.id).toBe(room.id);

    const a = client(port, room.slug, `${SESSION_COOKIE}=${await signSession(user)}`);
    const first = await a.next("welcome");
    expect(first.self.name).toBe("Ravi");
    const b = client(port, room.slug);
    const second = await b.next("welcome");
    expect(second.peers.map((p) => p.name)).toEqual(["Ravi"]);

    a.send({ type: "shape:add", shape });
    expect((await b.next("shape:add")).shape).toEqual(shape);
    a.send({ type: "cursor", x: 5, y: 6 });
    expect(await b.next("cursor")).toMatchObject({ x: 5, from: { name: "Ravi" } });

    // A late joiner receives the drawing.
    const c = client(port, room.slug);
    expect((await c.next("welcome")).shapes).toEqual([shape]);

    a.send({ type: "call:join" });
    b.send({ type: "call:join" });
    expect((await a.next("call:join")).from.id).toBe(second.self.id);
    a.send({ type: "signal", to: second.self.id, data: { description: "offer" } });
    expect((await b.next("signal")).from.id).toBe(first.self.id);

    b.send({ type: "shape:remove", id: shape.id });
    expect((await a.next("shape:remove")).id).toBe(shape.id);
    b.ws.close();
    expect((await a.next("call:leave")).from.id).toBe(second.self.id);
    await expect.poll(() => shapeStore.load(room.id)).toEqual([]);
    a.ws.close();
    c.ws.close();
  });

  it("refuses unknown rooms and foreign origins", async () => {
    const status = (path: string, headers: Record<string, string> = {}) =>
      new Promise<number>((resolve) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=${path}`, { headers });
        ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
        ws.on("error", () => {});
      });
    expect(await status("missing")).toBe(404);
    expect(await status("design-review", { origin: "https://evil.example" })).toBe(403);
  });
});
