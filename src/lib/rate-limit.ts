export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

export function createRateLimiter(
  maxRequests = 15,
  windowMs = 60_000,
  nowFn: () => number = () => Date.now()
): RateLimiter {
  const buckets = new Map<string, number[]>();

  function check(key: string): RateLimitResult {
    const now = nowFn();
    const cutoff = now - windowMs;

    // Periodic cleanup to avoid unbounded growth on long-lived servers.
    if (buckets.size > 500) {
      for (const [k, stamps] of buckets.entries()) {
        const active = stamps.filter((ts) => ts > cutoff);
        if (active.length === 0) buckets.delete(k);
        else buckets.set(k, active);
      }
    }

    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
      buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(now);
    buckets.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  return { check };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export const defaultChatRateLimiter = createRateLimiter(15, 60_000);
