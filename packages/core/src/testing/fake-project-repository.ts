import type { Project } from "../domain/project.js";
import type { ProviderError } from "../domain/provider-error.js";
import type { ProjectRepository } from "../ports/project-repository.js";
import { ok, type Result } from "../result.js";

/** Stockage des projets en mémoire, pour les tests. */
export class FakeProjectRepository implements ProjectRepository {
  constructor(private readonly projects: Project[] = []) {}

  async listActive(): Promise<Result<Project[], ProviderError>> {
    return ok(this.projects.filter((project) => project.status === "active"));
  }
}
