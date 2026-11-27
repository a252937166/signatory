import { settings } from "./chain";

/**
 * The caps that keep an open demo from emptying its own wallets.
 *
 * Everything here lives in this process's memory, which is right for one `next start` server.
 * On serverless hosting every instance would keep its own copy and forget it on a cold start:
 * move these to a shared store before relying on them there.
 */

// ---- sliding windows per visitor ----

const hits = new Map<string, number[]>();

/** Records a use of `bucket` and reports whether it went over `max` within `windowMs`. */
export function overLimit(bucket: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(bucket) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(bucket, recent);
    return true;
  }
  recent.push(now);
  hits.set(bucket, recent);
  if (hits.size > 20_000) {
    for (const [key, times] of hits) if (times.every((t) => now - t > 86_400_000)) hits.delete(key);
  }
  return false;
}

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/**
 * The caller's address. A client can write any X-Forwarded-For it likes, so the first entry is
 * never trusted: set TRUSTED_IP_HEADER to the header your host sets itself, otherwise the entry
 * your own proxy appended last is used.
 */
export function clientIp(request: Request): string {
  const trusted = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trusted) return request.headers.get(trusted)?.split(",")[0]?.trim() || "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",").at(-1)?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

// ---- the relayer's daily gas budget ----

let day = "";
let spent = 0n;
let drips = 0;

function roll() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    spent = 0n;
    drips = 0;
  }
}

export const budget = {
  /** True if the relayer may still commit `cost` wei of gas today. */
  allows(cost: bigint): boolean {
    roll();
    return spent + cost <= settings.dailyBudget;
  },
  add(cost: bigint) {
    roll();
    spent += cost;
  },
  /** Replaces an estimate with what the transaction really cost. */
  settle(estimate: bigint, actual: bigint) {
    roll();
    spent += actual - estimate;
    if (spent < 0n) spent = 0n;
  },
  /** Share of today's budget still unspent, 0 to 1. */
  left(): number {
    roll();
    if (settings.dailyBudget === 0n) return 0;
    const remaining = settings.dailyBudget - spent;
    return remaining <= 0n ? 0 : Number((remaining * 1000n) / settings.dailyBudget) / 1000;
  },
};

export const faucetDay = {
  allows(): boolean {
    roll();
    return drips < settings.dripsPerDay;
  },
  add() {
    roll();
    drips += 1;
  },
};
