import { iceServers } from "@/lib/ice";

export const dynamic = "force-dynamic";

/** Guests can join calls, so this needs no sign-in. */
export function GET() {
  return Response.json({ iceServers: iceServers() }, { headers: { "Cache-Control": "no-store" } });
}
