import { z } from "zod";
import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

export const pullRequestStateSchema = z.enum(["open", "closed", "merged"]);
export type PullRequestState = z.infer<typeof pullRequestStateSchema>;

/** État agrégé de la CI sur le dernier commit de la PR. */
export const checksStatusSchema = z.enum(["pending", "success", "failure", "none"]);
export type ChecksStatus = z.infer<typeof checksStatusSchema>;

export const pullRequestSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  body: z.string(),
  url: z.url(),
  state: pullRequestStateSchema,
  headBranch: z.string().min(1),
  baseBranch: z.string().min(1),
  headSha: z.string().min(1),
  /** Chemins modifiés, relatifs à la racine du dépôt. */
  changedFiles: z.array(z.string()),
  checks: checksStatusSchema,
});
export type PullRequest = z.infer<typeof pullRequestSchema>;

export const mergeMethodSchema = z.enum(["merge", "squash", "rebase"]);
export type MergeMethod = z.infer<typeof mergeMethodSchema>;

export const mergeResultSchema = z.object({ sha: z.string().min(1) });
export type MergeResult = z.infer<typeof mergeResultSchema>;

/** Port vers l'hébergeur git du dépôt produit. Une instance est liée à un seul dépôt. */
export interface GitProvider {
  getPullRequest(number: number): Promise<Result<PullRequest, ProviderError>>;
  listOpenPullRequests(): Promise<Result<PullRequest[], ProviderError>>;
  /** Échoue avec `conflict` si la PR n'est pas mergeable (déjà fermée, conflits…). */
  mergePullRequest(
    number: number,
    method: MergeMethod,
  ): Promise<Result<MergeResult, ProviderError>>;
  isBranchProtected(branch: string): Promise<Result<boolean, ProviderError>>;
}
