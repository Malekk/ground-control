import type { ProviderError } from "../domain/provider-error.js";
import type { Run } from "../domain/run.js";
import type { Result } from "../result.js";

/** Port vers le stockage des exécutions (table `runs`, D-032). Méthodes ajoutées au besoin des tickets. */
export interface RunRepository {
  /** Exécutions `running` démarrées avant cette date (tous projets, accès système). */
  listRunningStartedBefore(date: Date): Promise<Result<Run[], ProviderError>>;
  /** Passe une exécution en `failed` ; `conflict` si elle n'est plus `running`. */
  markFailed(runId: Run["id"], finishedAt: Date): Promise<Result<Run, ProviderError>>;
}
