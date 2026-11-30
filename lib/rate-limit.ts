const hits = new Map<string, { count: number; reset: number }>();

/** Fixed-window limiter kept in memory, enough for a single server instance. */
export function allow(key: string, limit = 10, windowMs = 60_000, now = Date.now()): boolean {
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }
  const entry = hits.get(key);
  if (!entry || entry.reset <= now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}
