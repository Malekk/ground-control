import type { ProviderError } from "../domain/provider-error.js";
import type { Lock, LockProvider } from "../ports/lock-provider.js";
import { ok, type Result } from "../result.js";

/** Verrous en mémoire avec expiration, pour les tests. Atomique comme `SET NX`. */
export class FakeLockProvider implements LockProvider {
  private readonly locks = new Map<string, { token: string; expiresAt: number }>();
  private nextToken = 1;

  constructor(private readonly now: () => Date = () => new Date()) {}

  isHeld(key: string): boolean {
    const lock = this.locks.get(key);
    return lock !== undefined && lock.expiresAt > this.now().getTime();
  }

  async acquire(key: string, ttlSeconds: number): Promise<Result<Lock | null, ProviderError>> {
    if (this.isHeld(key)) return ok(null);
    const token = `token-${this.nextToken++}`;
    this.locks.set(key, { token, expiresAt: this.now().getTime() + ttlSeconds * 1000 });
    return ok({ key, token });
  }

  async release(lock: Lock): Promise<Result<boolean, ProviderError>> {
    const current = this.locks.get(lock.key);
    if (!current || current.token !== lock.token || !this.isHeld(lock.key)) return ok(false);
    this.locks.delete(lock.key);
    return ok(true);
  }
}
