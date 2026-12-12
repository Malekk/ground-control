import type { Project } from "../domain/project";
import type { ProviderError } from "../domain/provider-error";
import type { Result } from "../result";

/** Port vers le stockage des projets (table `projects`, D-032). Méthodes ajoutées au besoin des tickets. */
export interface ProjectRepository {
  /** Projets au statut `active` (tous propriétaires, accès système). */
  listActive(): Promise<Result<Project[], ProviderError>>;
}
