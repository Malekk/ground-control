import type { Project } from "../domain/project";
import type { ProviderError } from "../domain/provider-error";
import type { ProjectRepository } from "../ports/project-repository";
import { ok, type Result } from "../result";

/** Stockage des projets en mémoire, pour les tests. */
export class FakeProjectRepository implements ProjectRepository {
  constructor(private readonly projects: Project[] = []) {}

  async listActive(): Promise<Result<Project[], ProviderError>> {
    return ok(this.projects.filter((project) => project.status === "active"));
  }
}
