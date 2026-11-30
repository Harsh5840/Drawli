import { createHmac } from "node:crypto";

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const STUN: IceServer[] = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
const TTL_SECONDS = 6 * 60 * 60;

/**
 * STUN always, plus a TURN relay when TURN_URLS is set.
 * TURN_SECRET (coturn "use-auth-secret") issues credentials that expire.
 * TURN_USERNAME and TURN_CREDENTIAL serve hosted relays with fixed credentials.
 */
export function iceServers(env: Record<string, string | undefined> = process.env, now = Date.now()): IceServer[] {
  const urls = (env.TURN_URLS ?? "").split(",").map((u) => u.trim()).filter(Boolean);
  if (urls.length === 0) return STUN;
  if (env.TURN_SECRET) {
    const username = `${Math.floor(now / 1000) + TTL_SECONDS}:drawli`;
    const credential = createHmac("sha1", env.TURN_SECRET).update(username).digest("base64");
    return [...STUN, { urls, username, credential }];
  }
  if (env.TURN_USERNAME && env.TURN_CREDENTIAL) {
    return [...STUN, { urls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL }];
  }
  return STUN;
}
