// How many login codes one visitor can have sent, whatever addresses they type
// (D-047). lib/login-code.ts already limits each address.
//
// Counts live in this server's memory: free, and no visitor's IP address is
// stored. Each running copy of the app counts separately and starts again when
// it restarts, so this slows abuse down rather than being an exact limit.
import { isIPv6 } from "node:net";

/** Enough for a group sharing one connection, such as an event's Wi-Fi. */
export const CODES_PER_VISITOR = 20;
const WINDOW_MS = 60 * 60 * 1000;
/** Keeps memory small even if requests come from a great many addresses. */
const MAX_VISITORS = 10_000;

/** The first four groups of an IPv6 address: one household usually owns all the rest. */
function ipv6Network(ip: string): string {
  const [head, tail] = ip.split("%")[0].toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const gap = tail === undefined ? [] : Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0");
  return [...start, ...gap, ...end].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** Who is asking, or null when unknown. Vercel sets these headers itself, so a visitor can't fake them there. */
export function visitorKey(headers: Pick<Headers, "get">): string | null {
  const ip = (headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0] ?? "").trim();
  if (!ip) return null;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  return isIPv6(ip) ? ipv6Network(ip) : ip;
}

export function createVisitorLimit(max: number, windowMs: number, maxVisitors = MAX_VISITORS) {
  const seen = new Map<string, { count: number; since: number }>();
  /** Counts one request. False means this visitor has used up their allowance. */
  return function allow(key: string | null, now: number): boolean {
    if (key === null) return true;
    const entry = seen.get(key);
    if (entry && now - entry.since < windowMs) {
      if (entry.count >= max) return false;
      entry.count += 1;
      return true;
    }
    // Map keeps insertion order, so the first key is the oldest window.
    seen.delete(key);
    if (seen.size >= maxVisitors) seen.delete(seen.keys().next().value!);
    seen.set(key, { count: 1, since: now });
    return true;
  };
}

export const allowLoginCode = createVisitorLimit(CODES_PER_VISITOR, WINDOW_MS);
