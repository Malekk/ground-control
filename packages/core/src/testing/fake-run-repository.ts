import { type ProviderError, providerError } from "../domain/provider-error.js";
import type { Run } from "../domain/run.js";
import type { RunRepository } from "../ports/run-repository.js";
import { err, ok, type Result } from "../result.js";

/** Stockage des exécutions en mémoire, pour les tests. */
export class FakeRunRepository implements RunRepository {
  private readonly runs: Run[];

  constructor(runs: Run[] = []) {
    this.runs = runs.map((run) => ({ ...run }));
  }

  get all(): readonly Run[] {
    return this.runs.map((run) => ({ ...run }));
  }

  async listRunningStartedBefore(date: Date): Promise<Result<Run[], ProviderError>> {
    return ok(
      this.runs
        .filter((run) => run.status === "running" && run.startedAt && run.startedAt < date)
        .map((run) => ({ ...run })),
    );
  }

  async markFailed(runId: string, finishedAt: Date): Promise<Result<Run, ProviderError>> {
    const run = this.runs.find((candidate) => candidate.id === runId);
    if (!run) return err(providerError("not_found", `exécution ${runId} introuvable`));
    if (run.status !== "running") {
      return err(providerError("conflict", `exécution ${runId} n'est plus en cours`));
    }
    Object.assign(run, { status: "failed", finishedAt, updatedAt: finishedAt });
    return ok({ ...run });
  }
}
