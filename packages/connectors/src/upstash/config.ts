import { Client, Receiver } from "@upstash/qstash";
import { Redis } from "@upstash/redis";
import { z } from "zod";
import { QStashScheduler } from "./qstash-scheduler.js";
import type { QStashSignatureVerifier } from "./qstash-signature.js";
import { RedisLockProvider } from "./redis-lock-provider.js";
import { RedisRateLimiter } from "./redis-rate-limiter.js";

/** Variables d'environnement Upstash (serveur uniquement, voir `.env.example`). */
export const upstashEnvSchema = z.object({
  UPSTASH_REDIS_REST_URL: z.url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  QSTASH_TOKEN: z.string().min(1),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
});
export type UpstashEnv = z.infer<typeof upstashEnvSchema>;

/** Construit les adaptateurs Upstash réels. Aucun appel réseau tant qu'ils ne sont pas utilisés. */
export const createUpstashAdapters = (env: UpstashEnv) => {
  const redis = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
  const verifier: QStashSignatureVerifier = new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
    devMode: false,
  });
  return {
    locks: new RedisLockProvider(redis),
    rateLimiter: new RedisRateLimiter(redis),
    scheduler: new QStashScheduler(
      new Client({ token: env.QSTASH_TOKEN }),
      env.NEXT_PUBLIC_APP_URL,
    ),
    verifier,
    appUrl: env.NEXT_PUBLIC_APP_URL,
  };
};
