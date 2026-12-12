import { type ProviderError, providerError } from "../domain/provider-error.js";
import { SecretValue } from "../domain/secret-value.js";
import {
  type PutSecretInput,
  putSecretInputSchema,
  type SecretRef,
  type SecretStore,
} from "../ports/secret-store.js";
import { err, ok, type Result } from "../result.js";

type StoredSecret = { name: string; value: string };

/** Coffre en mémoire, pour les tests. */
export class FakeSecretStore implements SecretStore {
  private readonly secrets = new Map<SecretRef, StoredSecret>();

  constructor(private readonly generateId: () => string = () => crypto.randomUUID()) {}

  get size(): number {
    return this.secrets.size;
  }

  async put(input: PutSecretInput): Promise<Result<SecretRef, ProviderError>> {
    const parsed = putSecretInputSchema.safeParse(input);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const nameTaken = [...this.secrets.values()].some((s) => s.name === parsed.data.name);
    if (nameTaken)
      return err(providerError("conflict", `le secret ${parsed.data.name} existe déjà`));
    const ref = this.generateId();
    this.secrets.set(ref, { name: parsed.data.name, value: input.value.reveal() });
    return ok(ref);
  }

  async get(ref: SecretRef): Promise<Result<SecretValue, ProviderError>> {
    const secret = this.secrets.get(ref);
    return secret ? ok(new SecretValue(secret.value)) : err(notFound(ref));
  }

  async delete(ref: SecretRef): Promise<Result<void, ProviderError>> {
    if (!this.secrets.delete(ref)) return err(notFound(ref));
    return ok(undefined);
  }
}

const notFound = (ref: SecretRef): ProviderError =>
  providerError("not_found", `secret ${ref} introuvable`);
