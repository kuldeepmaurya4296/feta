import "server-only";
import { createHmac } from "node:crypto";
import type { Db } from "mongodb";
import { col } from "../db/collections";
import { env } from "../env";
import { isDuplicateKey } from "./errors";

/**
 * Fixed-window counters in MongoDB (no Redis to pay for). The key's identifier is an HMAC, so no phone,
 * email or IP is stored. Documents expire with their window through a TTL index on `expiresAt`.
 */
export interface RateLimitRule {
  /** Short name, e.g. "otp-request". Part of the key. */
  name: string;
  limit: number;
  windowSec: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Seconds until the window resets. */
  retryAfter: number;
}

function hashKey(raw: string): string {
  // AUTH_SECRET keeps the hashes from being reversed by trying every phone number.
  return createHmac("sha256", env().authSecret ?? "feta-rate-limit").update(raw).digest("base64url").slice(0, 32);
}

export async function hitRateLimit(rule: RateLimitRule, rawKey: string, opts: { now?: Date; db?: Db } = {}): Promise<RateLimitResult> {
  const now = (opts.now ?? new Date()).getTime();
  const windowMs = rule.windowSec * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const _id = `${rule.name}:${hashKey(rawKey)}:${windowStart}`;
  const limits = col("rateLimits", opts.db);
  for (let attempt = 0; ; attempt++) {
    try {
      const doc = await limits.findOneAndUpdate(
        { _id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
        { upsert: true, returnDocument: "after" }
      );
      const count = doc?.count ?? 1;
      return {
        allowed: count <= rule.limit,
        remaining: Math.max(0, rule.limit - count),
        retryAfter: Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000)),
      };
    } catch (e) {
      if (isDuplicateKey(e) && attempt === 0) continue;
      throw e;
    }
  }
}

/** Current count without adding to it, e.g. failed sign-ins so far this hour. */
export async function peekRateLimit(rule: RateLimitRule, rawKey: string, opts: { now?: Date; db?: Db } = {}): Promise<number> {
  const now = (opts.now ?? new Date()).getTime();
  const windowMs = rule.windowSec * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const doc = await col("rateLimits", opts.db).findOne({ _id: `${rule.name}:${hashKey(rawKey)}:${windowStart}` });
  return doc?.count ?? 0;
}
