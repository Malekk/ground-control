import type { ProviderError } from "../domain/provider-error.js";
import type { Spec } from "../domain/spec.js";
import type { Result } from "../result.js";

/** Nouvelle version de spec, toujours créée en brouillon (D-008). */
export type NewSpecVersion = Pick<Spec, "projectId" | "version" | "title" | "content">;

export type SpecApproval = {
  /** Version qui passe en `approved`. */
  approveId: Spec["id"];
  /** Version validée précédente, qui passe en `archived` ; `null` s'il n'y en a pas. */
  archiveId: Spec["id"] | null;
};

/** Port vers le stockage des specs (table `specs`, D-032). */
export interface SpecRepository {
  /** Dernière version du projet ; `null` si le projet n'a pas encore de spec. */
  findLatest(projectId: Spec["projectId"]): Promise<Result<Spec | null, ProviderError>>;
  /** Version validée active du projet ; `null` s'il n'y en a pas. */
  findApproved(projectId: Spec["projectId"]): Promise<Result<Spec | null, ProviderError>>;
  /** `not_found` si la version n'existe pas. */
  findByVersion(
    projectId: Spec["projectId"],
    version: Spec["version"],
  ): Promise<Result<Spec, ProviderError>>;
  /** Insère une version brouillon ; `conflict` si ce numéro existe déjà pour le projet. */
  insertDraft(spec: NewSpecVersion): Promise<Result<Spec, ProviderError>>;
  /** Valide une version et archive la précédente, de façon atomique. */
  saveApproval(approval: SpecApproval): Promise<Result<Spec, ProviderError>>;
}
