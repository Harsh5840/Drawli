import { randomUUID } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { Hub } from "./hub";
import { userColor, type ClientMessage } from "./protocol";
import { findRoom, shapeStore } from "./rooms";
import { readCookie, SESSION_COOKIE, verifySession } from "./session";

const HEARTBEAT_MS = 30_000;

function sameOrigin(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (!origin) return true; // Non-browser clients send no Origin and carry no ambient cookies.
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function reject(socket: Duplex, status: string) {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
}

/**
 * Adds the /ws collaboration endpoint to an HTTP server.
 * Anyone with a room link may join. Signed-in users appear under their own name.
 */
export function attachRealtime(server: Server, other?: (r: IncomingMessage, s: Duplex, head: Buffer) => void) {
  const hub = new Hub(shapeStore);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  const alive = new WeakSet<WebSocket>();

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT_MS);
  server.on("close", () => clearInterval(heartbeat));

  server.on("upgrade", async (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws") {
      if (other) other(request, socket, head);
      else socket.destroy();
      return;
    }
    socket.on("error", () => socket.destroy());
    try {
      if (!sameOrigin(request)) return reject(socket, "403 Forbidden");
      const room = await findRoom(url.searchParams.get("room") ?? "");
      if (!room) return reject(socket, "404 Not Found");
      const user = await verifySession(readCookie(request.headers.cookie, SESSION_COOKIE));

      wss.handleUpgrade(request, socket, head, (ws) => {
        const id = randomUUID();
        const name = user?.name ?? `Guest ${Math.floor(Math.random() * 1000)}`;
        alive.add(ws);
        ws.on("pong", () => alive.add(ws));
        ws.on("error", (error) => console.error("WebSocket error", error));

        const joined = hub.join(room.id, {
          peer: { id, name, color: userColor(id) },
          send: (message) => {
            if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
          },
        });
        joined.catch((error) => {
          console.error("Failed to join room", error);
          ws.close(1011);
        });

        ws.on("message", (raw) => {
          void joined.then(() => {
            try {
              const message = JSON.parse(raw.toString()) as ClientMessage;
              if (message && typeof message === "object") hub.handle(room.id, id, message);
            } catch {
              // Ignore malformed frames.
            }
          }, () => {});
        });
        ws.on("close", () => {
          void joined.then(() => hub.leave(room.id, id), () => {});
        });
      });
    } catch (error) {
      console.error("WebSocket upgrade failed", error);
      reject(socket, "500 Internal Server Error");
    }
  });

  return wss;
}
