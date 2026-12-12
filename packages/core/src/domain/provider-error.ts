import { z } from "zod";

/** Catégories d'échec communes à tous les adaptateurs de fournisseurs externes. */
export const providerErrorKindSchema = z.enum([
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
export type ProviderErrorKind = z.infer<typeof providerErrorKindSchema>;

export const providerErrorSchema = z.object({
  kind: providerErrorKindSchema,
  /** Message lisible, sans secret ni donnée sensible. */
  message: z.string(),
  /** Délai conseillé avant nouvelle tentative (limitation de débit). */
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type ProviderError = z.infer<typeof providerErrorSchema>;

export const providerError = (
  kind: ProviderErrorKind,
  message: string,
  retryAfterSeconds?: number,
): ProviderError =>
  retryAfterSeconds === undefined ? { kind, message } : { kind, message, retryAfterSeconds };
