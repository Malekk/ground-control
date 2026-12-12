import { type ProviderError, providerError } from "../domain/provider-error.js";
import type { Spec } from "../domain/spec.js";
import type { NewSpecVersion, SpecApproval, SpecRepository } from "../ports/spec-repository.js";
import { err, ok, type Result } from "../result.js";

/** Stockage des specs en mémoire, pour les tests. */
export class FakeSpecRepository implements SpecRepository {
  private readonly specs: Spec[] = [];

  constructor(
    private readonly generateId: () => string = () => crypto.randomUUID(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Toutes les versions, dans l'ordre d'insertion. */
  get all(): readonly Spec[] {
    return this.specs.map((spec) => ({ ...spec }));
  }

  async findLatest(projectId: string): Promise<Result<Spec | null, ProviderError>> {
    const versions = this.ofProject(projectId).sort((a, b) => b.version - a.version);
    return ok(versions[0] ?? null);
  }

  async findApproved(projectId: string): Promise<Result<Spec | null, ProviderError>> {
    return ok(this.ofProject(projectId).find((spec) => spec.status === "approved") ?? null);
  }

  async findByVersion(projectId: string, version: number): Promise<Result<Spec, ProviderError>> {
    const spec = this.ofProject(projectId).find((s) => s.version === version);
    return spec
      ? ok(spec)
      : err(providerError("not_found", `version ${version} introuvable pour ce projet`));
  }

  async insertDraft(input: NewSpecVersion): Promise<Result<Spec, ProviderError>> {
    if (this.ofProject(input.projectId).some((s) => s.version === input.version)) {
      return err(providerError("conflict", `la version ${input.version} existe déjà`));
    }
    const now = this.now();
    const spec: Spec = {
      ...input,
      id: this.generateId(),
      status: "draft",
      createdAt: now,
      updatedAt: now,
    };
    this.specs.push(spec);
    return ok({ ...spec });
  }

  async saveApproval(approval: SpecApproval): Promise<Result<Spec, ProviderError>> {
    const target = this.specs.find((s) => s.id === approval.approveId);
    if (!target) return err(providerError("not_found", "version à valider introuvable"));
    const archived = approval.archiveId
      ? this.specs.find((s) => s.id === approval.archiveId)
      : undefined;
    if (approval.archiveId && !archived) {
      return err(providerError("not_found", "version à archiver introuvable"));
    }
    const now = this.now();
    if (archived) Object.assign(archived, { status: "archived", updatedAt: now });
    Object.assign(target, { status: "approved", updatedAt: now });
    return ok({ ...target });
  }

  private ofProject(projectId: string): Spec[] {
    return this.specs.filter((spec) => spec.projectId === projectId).map((spec) => ({ ...spec }));
  }
}
