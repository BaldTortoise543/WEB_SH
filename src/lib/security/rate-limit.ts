import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";

export type RateLimitTier = "auth" | "upload" | "general";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  retryAfterSeconds: number;
  source: "upstash" | "dev-fallback" | "fail-closed";
}

export interface RateLimiterLike {
  limit(identifier: string): Promise<{
    success: boolean;
    limit: number;
    remaining: number;
    reset: number;
  }>;
}

const TIER_CONFIG: Record<
  RateLimitTier,
  { requests: number; window: `${number} ${"m" | "s"}`; windowMs: number }
> = {
  auth: { requests: 5, window: "1 m", windowMs: 60_000 },
  upload: { requests: 10, window: "10 m", windowMs: 600_000 },
  general: { requests: 60, window: "1 m", windowMs: 60_000 },
};

const cachedLimiters = new Map<RateLimitTier, Ratelimit>();

export function isUpstashConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return Boolean(
    url &&
      token &&
      !url.includes("your-upstash-url") &&
      !token.includes("your-upstash-token")
  );
}

function getUpstashLimiter(tier: RateLimitTier): Ratelimit | null {
  if (!isUpstashConfigured()) return null;

  const existing = cachedLimiters.get(tier);
  if (existing) return existing;

  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });

  const cfg = TIER_CONFIG[tier];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(cfg.requests, cfg.window),
    prefix: `edulms:rl:${tier}`,
  });

  cachedLimiters.set(tier, limiter);
  return limiter;
}

export function buildRateLimitKey(ip: string, userId?: string | null): string {
  const cleanIp = ip.trim() || "unknown-ip";
  return userId ? `${cleanIp}:${userId}` : cleanIp;
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown-ip";
  }
  return headers.get("x-real-ip")?.trim() || "unknown-ip";
}

export async function checkRateLimit(options: {
  tier: RateLimitTier;
  ip: string;
  userId?: string | null;
  limiterOverride?: RateLimiterLike;
}): Promise<RateLimitResult> {
  const cfg = TIER_CONFIG[options.tier];
  const key = buildRateLimitKey(options.ip, options.userId);
  const limiter = options.limiterOverride ?? getUpstashLimiter(options.tier);

  if (!limiter) {
    const isProd = process.env.NODE_ENV === "production";
    if (isProd) {
      logger.error("rate_limit.unconfigured_in_production", {
        tier: options.tier,
      });
      return {
        allowed: false,
        limit: cfg.requests,
        remaining: 0,
        resetMs: Date.now() + cfg.windowMs,
        retryAfterSeconds: Math.ceil(cfg.windowMs / 1000),
        source: "fail-closed",
      };
    }

    logger.warn("rate_limit.dev_fallback_open", {
      tier: options.tier,
      reason: "missing_upstash_env",
    });
    return {
      allowed: true,
      limit: cfg.requests,
      remaining: cfg.requests,
      resetMs: Date.now() + cfg.windowMs,
      retryAfterSeconds: 0,
      source: "dev-fallback",
    };
  }

  const res = await limiter.limit(key);
  const retryAfterSeconds = res.success
    ? 0
    : Math.max(1, Math.ceil((res.reset - Date.now()) / 1000));

  return {
    allowed: res.success,
    limit: res.limit,
    remaining: res.remaining,
    resetMs: res.reset,
    retryAfterSeconds,
    source: "upstash",
  };
}

export function createRateLimitResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      error:
        "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds || 60),
      },
    }
  );
}
