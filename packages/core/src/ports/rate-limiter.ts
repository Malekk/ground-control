import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

/** Limite des appels IA : 30 par minute et par utilisateur (D-025). */
export const LLM_RATE_LIMIT = { limit: 30, windowSeconds: 60 } as const;

export const rateLimitKeys = {
  llmCalls: (userId: string) => `ratelimit:llm:${userId}`,
} as const;

export type RateLimitDecision = {
  allowed: boolean;
  remaining: number;
  /** Fin de la fenêtre en cours. */
  resetAt: Date;
};

/** Port vers un limiteur de débit à fenêtre fixe (Upstash Redis). */
export interface RateLimiter {
  /** Compte un appel et dit s'il est autorisé. */
  consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<Result<RateLimitDecision, ProviderError>>;
}
