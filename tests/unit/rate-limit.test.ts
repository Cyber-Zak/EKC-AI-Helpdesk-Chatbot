import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";

describe("createRateLimiter", () => {
  it("allows requests up to the limit, blocks excess with Retry-After, and resets after window", () => {
    let now = 1_000;
    const limiter = createRateLimiter(2, 10_000, () => now);

    expect(limiter.check("ip-a")).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(limiter.check("ip-a")).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });

    const blocked = limiter.check("ip-a");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Different IP is unaffected.
    expect(limiter.check("ip-b").allowed).toBe(true);

    // After window passes, IP is allowed again.
    now += 10_001;
    expect(limiter.check("ip-a").allowed).toBe(true);
  });
});
