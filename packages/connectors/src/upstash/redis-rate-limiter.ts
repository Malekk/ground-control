import {
  err,
  ok,
  type ProviderError,
  type RateLimitDecision,
  type RateLimiter,
  type Result,
} from "@ground-control/core";
import { z } from "zod";
import { upstashUnavailable } from "./errors.js";
import type { RedisCommands } from "./redis-lock-provider.js";

/** Compteur à fenêtre fixe, atomique : incrémente, pose l'expiration au premier appel, renvoie le TTL. */
export const FIXED_WINDOW_SCRIPT = `local count = redis.call("incr", KEYS[1])
if count == 1 then
  redis.call("expire", KEYS[1], ARGV[1])
end
return {count, redis.call("ttl", KEYS[1])}`;

const replySchema = z.tuple([z.coerce.number().int(), z.coerce.number().int()]);

/** Limitation de débit sur Upstash Redis, sans dépendance supplémentaire (D-025). */
export class RedisRateLimiter implements RateLimiter {
  constructor(
    private readonly redis: Pick<RedisCommands, "eval">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<Result<RateLimitDecision, ProviderError>> {
    let reply: unknown;
    try {
      reply = await this.redis.eval(FIXED_WINDOW_SCRIPT, [key], [String(windowSeconds)]);
    } catch {
      return err(upstashUnavailable("Redis"));
    }
    const parsed = replySchema.safeParse(reply);
    if (!parsed.success) {
      return err({ code: "invalid_response", message: "réponse inattendue du limiteur de débit" });
    }
    const [count, ttl] = parsed.data;
    const secondsLeft = ttl > 0 ? ttl : windowSeconds;
    return ok({
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: new Date(this.now().getTime() + secondsLeft * 1000),
    });
  }
}
