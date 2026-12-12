import { type Spec, type SpecContent, specContentSchema } from "../domain/spec.js";
import { err, ok, type Result } from "../result.js";
import type { SpecError } from "./spec-errors.js";

/** Valide une spec proposée (ex. sortie du modèle) contre le schéma D-007. */
export const parseSpecContent = (input: unknown): Result<SpecContent, SpecError> => {
  const parsed = specContentSchema.safeParse(input);
  return parsed.success
    ? ok(parsed.data)
    : err({ code: "spec_invalid", message: parsed.error.message });
};

/** Une version validée ou archivée n'est plus modifiable (D-008). */
export const ensureEditable = (latest: Spec | null): Result<void, SpecError> =>
  latest && latest.status !== "draft"
    ? err({
        code: "spec_locked",
        message: `la version ${latest.version} est ${latest.status === "approved" ? "validée" : "archivée"} : ouvrez une nouvelle version pour la modifier`,
      })
    : ok(undefined);

/** Seul un brouillon sans question ouverte peut être validé (D-007, D-008). */
export const ensureApprovable = (spec: Spec): Result<void, SpecError> => {
  if (spec.status !== "draft") {
    return err({
      code: "spec_locked",
      message: `la version ${spec.version} n'est plus un brouillon`,
    });
  }
  const { openQuestions } = spec.content;
  if (openQuestions.length > 0) {
    return err({
      code: "spec_has_open_questions",
      message: `${openQuestions.length} question(s) ouverte(s) à résoudre avant validation`,
      openQuestions,
    });
  }
  return ok(undefined);
};

export const nextVersionNumber = (latest: Spec | null): number => (latest?.version ?? 0) + 1;
