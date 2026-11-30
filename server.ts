import { createServer } from "node:http";
import next from "next";
import { attachRealtime } from "./lib/realtime";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? "0.0.0.0";

async function main() {
  if (!dev && (process.env.JWT_SECRET ?? "").length < 16) {
    throw new Error("JWT_SECRET must be set to at least 16 characters");
  }
  const server = createServer();
  const app = next({ dev, hostname, port, httpServer: server });
  const handle = app.getRequestHandler();
  await app.prepare();
  server.on("request", (request, response) => void handle(request, response));
  const upgrade = app.getUpgradeHandler();
  attachRealtime(server, (request, socket, head) => {
    // Next's own hot-reload socket in development.
    if (dev) void upgrade(request, socket, head);
    else socket.destroy();
  });
  server.listen(port, hostname, () => console.log(`Drawli ready on http://localhost:${port}`));
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => process.exit(0));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
