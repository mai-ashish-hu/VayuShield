import type { Context } from "hono";
import type { WorkerEnv } from "../types";
import { sha256Hex, withD1Retry } from "./d1";

export interface RateLimitConfig {
  bucket: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetUnix: number;
  retryAfterSec: number;
}

function getClientIp(c: Context<{ Bindings: WorkerEnv }>): string {
  const cfIp = c.req.header("CF-Connecting-IP");
  if (cfIp) return cfIp.trim();
  const xff = c.req.header("X-Forwarded-For");
  if (xff) return xff.split(",")[0]?.trim() || "127.0.0.1";
  return "127.0.0.1";
}

export async function enforceRateLimit(
  c: Context<{ Bindings: WorkerEnv }>,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowBucket = Math.floor(nowSec / config.windowSeconds);
  const resetUnix = (windowBucket + 1) * config.windowSeconds;
  const retryAfterSec = Math.max(1, resetUnix - nowSec);

  const clientIp = getClientIp(c);
  const salt = c.env.RATE_LIMIT_SALT || "vayushield-default-rl-salt-v1";
  const ipHash = (await sha256Hex(`${salt}:${clientIp}:${windowBucket}`)).slice(0, 24);
  const rateKey = `${config.bucket}:${ipHash}:${windowBucket}`;

  const row = await withD1Retry(async () => {
    return c.env.DB.prepare(
      `INSERT INTO rate_limits (rate_key, hit_count, expires_at)
       VALUES (?, 1, ?)
       ON CONFLICT(rate_key) DO UPDATE SET hit_count = hit_count + 1
       RETURNING hit_count`
    )
      .bind(rateKey, resetUnix + 60)
      .first<{ hit_count: number }>();
  });

  const hits = row?.hit_count ?? 1;
  const remaining = Math.max(0, config.limit - hits);
  const allowed = hits <= config.limit;

  c.header("X-RateLimit-Limit", String(config.limit));
  c.header("X-RateLimit-Remaining", String(remaining));
  c.header("X-RateLimit-Reset", String(resetUnix));
  if (!allowed) {
    c.header("Retry-After", String(retryAfterSec));
  }

  return {
    allowed,
    limit: config.limit,
    remaining,
    resetUnix,
    retryAfterSec,
  };
}
