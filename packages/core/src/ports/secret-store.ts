import { z } from "zod";
import { idSchema } from "../domain/common.js";
import type { ProviderError } from "../domain/provider-error.js";
import type { SecretValue } from "../domain/secret-value.js";
import type { Result } from "../result.js";

/** Référence d'un secret (ex. `connections.vault_secret_id`) ; jamais le secret lui-même. */
export const secretRefSchema = idSchema;
export type SecretRef = z.infer<typeof secretRefSchema>;

export const putSecretInputSchema = z.object({
  /** Nom unique et descriptif, sans donnée sensible (ex. `project:<id>:github`). */
  name: z.string().trim().min(1),
  description: z.string().default(""),
});

export type PutSecretInput = z.input<typeof putSecretInputSchema> & { value: SecretValue };

/**
 * Port vers le coffre de secrets (Supabase Vault, D-006). Utilisé côté serveur uniquement.
 * Le secret ne sort du coffre que sous forme de `SecretValue`, masquée dans les logs.
 */
export interface SecretStore {
  /** Enregistre un nouveau secret ; échoue avec `conflict` si le nom existe déjà. */
  put(input: PutSecretInput): Promise<Result<SecretRef, ProviderError>>;
  get(ref: SecretRef): Promise<Result<SecretValue, ProviderError>>;
  delete(ref: SecretRef): Promise<Result<void, ProviderError>>;
}
