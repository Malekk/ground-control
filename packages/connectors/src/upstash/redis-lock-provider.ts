import {
  err,
  type Lock,
  type LockProvider,
  ok,
  type ProviderError,
  type Result,
} from "@ground-control/core";
import { upstashUnavailable } from "./errors.js";

/** Sous-ensemble du client `@upstash/redis` utilisé ici (injecté, factice en test). */
export type RedisCommands = {
  set(key: string, value: string, options: { nx: true; ex: number }): Promise<unknown>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
};

/** Supprime la clé seulement si elle porte encore notre jeton (pas de libération d'un verrou repris). */
export const RELEASE_LOCK_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end`;

/** Verrou distribué sur Upstash Redis : `SET key token NX EX ttl` (D-025). */
export class RedisLockProvider implements LockProvider {
  constructor(
    private readonly redis: RedisCommands,
    private readonly generateToken: () => string = () => crypto.randomUUID(),
  ) {}

  async acquire(key: string, ttlSeconds: number): Promise<Result<Lock | null, ProviderError>> {
    const token = this.generateToken();
    try {
      const reply = await this.redis.set(key, token, { nx: true, ex: ttlSeconds });
      return ok(reply === "OK" ? { key, token } : null);
    } catch {
      return err(upstashUnavailable("Redis"));
    }
  }

  async release(lock: Lock): Promise<Result<boolean, ProviderError>> {
    try {
      const deleted = await this.redis.eval(RELEASE_LOCK_SCRIPT, [lock.key], [lock.token]);
      return ok(Number(deleted) === 1);
    } catch {
      return err(upstashUnavailable("Redis"));
    }
  }
}
