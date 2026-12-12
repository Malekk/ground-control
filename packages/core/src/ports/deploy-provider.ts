import { z } from "zod";
import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

export const deploymentStatusSchema = z.enum(["pending", "succeeded", "failed", "cancelled"]);
export type DeploymentStatus = z.infer<typeof deploymentStatusSchema>;

export const deploymentEnvironmentSchema = z.enum(["production", "preview"]);
export type DeploymentEnvironment = z.infer<typeof deploymentEnvironmentSchema>;

export const deploymentSchema = z.object({
  id: z.string().min(1),
  commitSha: z.string().min(1),
  environment: deploymentEnvironmentSchema,
  status: deploymentStatusSchema,
  url: z.url().nullable(),
  createdAt: z.date(),
});
export type Deployment = z.infer<typeof deploymentSchema>;

/** Port vers la plateforme de déploiement du produit. */
export interface DeployProvider {
  getDeployment(id: string): Promise<Result<Deployment, ProviderError>>;
  /** Dernier déploiement du commit ; `not_found` s'il n'y en a aucun. */
  getDeploymentForCommit(
    commitSha: string,
    environment: DeploymentEnvironment,
  ): Promise<Result<Deployment, ProviderError>>;
}
