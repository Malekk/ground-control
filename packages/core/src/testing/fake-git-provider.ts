import { type ProviderError, providerError } from "../domain/provider-error.js";
import type { GitProvider, MergeMethod, MergeResult, PullRequest } from "../ports/git-provider.js";
import { err, ok, type Result } from "../result.js";

export type FakeMergeCall = { number: number; method: MergeMethod };

/** Implémentation en mémoire de `GitProvider`, pour les tests. */
export class FakeGitProvider implements GitProvider {
  private readonly pullRequests = new Map<number, PullRequest>();
  private readonly protectedBranches: Set<string>;
  /** Merges effectués, dans l'ordre. */
  readonly merges: FakeMergeCall[] = [];

  constructor(options: { pullRequests?: PullRequest[]; protectedBranches?: string[] } = {}) {
    for (const pullRequest of options.pullRequests ?? []) this.setPullRequest(pullRequest);
    this.protectedBranches = new Set(options.protectedBranches ?? ["main"]);
  }

  /** Ajoute ou remplace une PR (simule un événement côté hébergeur). */
  setPullRequest(pullRequest: PullRequest): void {
    this.pullRequests.set(pullRequest.number, pullRequest);
  }

  async getPullRequest(number: number): Promise<Result<PullRequest, ProviderError>> {
    const pullRequest = this.pullRequests.get(number);
    return pullRequest ? ok(pullRequest) : err(notFound(number));
  }

  async listOpenPullRequests(): Promise<Result<PullRequest[], ProviderError>> {
    return ok([...this.pullRequests.values()].filter((pr) => pr.state === "open"));
  }

  async mergePullRequest(
    number: number,
    method: MergeMethod,
  ): Promise<Result<MergeResult, ProviderError>> {
    const pullRequest = this.pullRequests.get(number);
    if (!pullRequest) return err(notFound(number));
    if (pullRequest.state !== "open") {
      return err(providerError("conflict", `PR #${number} n'est pas ouverte`));
    }
    this.pullRequests.set(number, { ...pullRequest, state: "merged" });
    this.merges.push({ number, method });
    return ok({ sha: `merge-${pullRequest.headSha}` });
  }

  async isBranchProtected(branch: string): Promise<Result<boolean, ProviderError>> {
    return ok(this.protectedBranches.has(branch));
  }
}

const notFound = (number: number): ProviderError =>
  providerError("not_found", `PR #${number} introuvable`);
