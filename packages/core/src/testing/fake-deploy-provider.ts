import { type ProviderError, providerError } from "../domain/provider-error.js";
import type {
  Deployment,
  DeploymentEnvironment,
  DeployProvider,
} from "../ports/deploy-provider.js";
import { err, ok, type Result } from "../result.js";

/** Implémentation en mémoire de `DeployProvider`, pour les tests. */
export class FakeDeployProvider implements DeployProvider {
  private readonly deployments: Deployment[] = [];

  constructor(deployments: Deployment[] = []) {
    for (const deployment of deployments) this.setDeployment(deployment);
  }

  /** Ajoute ou remplace un déploiement (simule la plateforme). */
  setDeployment(deployment: Deployment): void {
    const index = this.deployments.findIndex((existing) => existing.id === deployment.id);
    if (index === -1) this.deployments.push(deployment);
    else this.deployments[index] = deployment;
  }

  async getDeployment(id: string): Promise<Result<Deployment, ProviderError>> {
    const deployment = this.deployments.find((existing) => existing.id === id);
    return deployment
      ? ok(deployment)
      : err(providerError("not_found", `déploiement ${id} introuvable`));
  }

  async getDeploymentForCommit(
    commitSha: string,
    environment: DeploymentEnvironment,
  ): Promise<Result<Deployment, ProviderError>> {
    const latest = this.deployments
      .filter((d) => d.commitSha === commitSha && d.environment === environment)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return latest
      ? ok(latest)
      : err(providerError("not_found", `aucun déploiement ${environment} pour ${commitSha}`));
  }
}
