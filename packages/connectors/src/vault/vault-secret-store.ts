import {
  err,
  ok,
  type ProviderError,
  type PutSecretInput,
  providerError,
  putSecretInputSchema,
  type Result,
  type SecretRef,
  type SecretStore,
  SecretValue,
} from "@ground-control/core";
import { pgErrorCode, type VaultSql } from "@ground-control/db/system";

/**
 * Adaptateur Supabase Vault du port SecretStore (D-006). Côté serveur uniquement.
 * Les messages d'erreur sont fixes : une erreur Postgres peut contenir la valeur insérée, donc le secret.
 */
export class VaultSecretStore implements SecretStore {
  constructor(private readonly vault: VaultSql) {}

  async put(input: PutSecretInput): Promise<Result<SecretRef, ProviderError>> {
    const parsed = putSecretInputSchema.safeParse(input);
    if (!parsed.success) return err(providerError("invalid_request", "nom de secret invalide"));
    try {
      const ref = await this.vault.createSecret({
        name: parsed.data.name,
        description: parsed.data.description,
        secret: input.value.reveal(),
      });
      return ok(ref);
    } catch (error) {
      return err(toProviderError(error));
    }
  }

  async get(ref: SecretRef): Promise<Result<SecretValue, ProviderError>> {
    try {
      const value = await this.vault.readSecret(ref);
      return value === null ? err(notFound()) : ok(new SecretValue(value));
    } catch (error) {
      return err(toProviderError(error));
    }
  }

  async delete(ref: SecretRef): Promise<Result<void, ProviderError>> {
    try {
      return (await this.vault.deleteSecret(ref)) ? ok(undefined) : err(notFound());
    } catch (error) {
      return err(toProviderError(error));
    }
  }
}

const notFound = (): ProviderError => providerError("not_found", "secret introuvable");

function toProviderError(error: unknown): ProviderError {
  switch (pgErrorCode(error)) {
    case "23505":
      return providerError("conflict", "un secret porte déjà ce nom");
    case "42501":
      return providerError("forbidden", "accès au coffre refusé");
    case "22P02":
      return providerError("invalid_request", "référence de secret invalide");
    default:
      return providerError("unavailable", "coffre de secrets indisponible");
  }
}
