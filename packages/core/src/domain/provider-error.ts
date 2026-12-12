import { z } from "zod";

/** Codes d'échec communs à tous les adaptateurs de fournisseurs externes (D-029). */
export const providerErrorCodeSchema = z.enum([
  "not_found",
  "unauthorized",
  "forbidden",
  "rate_limited",
  "conflict",
  "invalid_request",
  "invalid_response",
  "unsupported",
  "unavailable",
]);
export type ProviderErrorCode = z.infer<typeof providerErrorCodeSchema>;

export const providerErrorSchema = z.object({
  code: providerErrorCodeSchema,
  /** Message lisible, sans secret ni donnée sensible. */
  message: z.string(),
  /** Délai conseillé avant nouvelle tentative (limitation de débit). */
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type ProviderError = z.infer<typeof providerErrorSchema>;

export const providerError = (
  code: ProviderErrorCode,
  message: string,
  retryAfterSeconds?: number,
): ProviderError =>
  retryAfterSeconds === undefined ? { code, message } : { code, message, retryAfterSeconds };
