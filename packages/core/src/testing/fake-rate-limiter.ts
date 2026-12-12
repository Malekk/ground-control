import type { ProviderError } from "../domain/provider-error.js";
import type { RateLimitDecision, RateLimiter } from "../ports/rate-limiter.js";
import { ok, type Result } from "../result.js";

/** Limiteur à fenêtre fixe en mémoire, pour les tests. */
export class FakeRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  async consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<Result<RateLimitDecision, ProviderError>> {
    const now = this.now().getTime();
    const current = this.windows.get(key);
    const window =
      current && current.resetAt > now
        ? current
        : { count: 0, resetAt: now + windowSeconds * 1000 };
    window.count += 1;
    this.windows.set(key, window);
    return ok({
      allowed: window.count <= limit,
      remaining: Math.max(0, limit - window.count),
      resetAt: new Date(window.resetAt),
    });
  }
}
