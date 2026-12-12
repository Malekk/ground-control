import type { ProviderError } from "../domain/provider-error.js";

/** Erreurs typées du domaine de la spec, au format `{ code, message }` (D-029). */
export type SpecError =
  | { code: "spec_invalid"; message: string }
  | { code: "spec_locked"; message: string }
  | { code: "spec_has_open_questions"; message: string; openQuestions: string[] }
  | { code: "spec_not_found"; message: string }
  | { code: "spec_not_approved"; message: string }
  | { code: "approval_requires_human"; message: string }
  | { code: "storage_error"; message: string; cause: ProviderError };

export type SpecErrorCode = SpecError["code"];

export const storageError = (cause: ProviderError): SpecError => ({
  code: "storage_error",
  message: `stockage indisponible : ${cause.message}`,
  cause,
});
