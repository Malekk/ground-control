import { describe, expect, it } from "vitest";
import { type PullRequest, pullRequestSchema } from "../ports/git-provider.js";
import { FakeGitProvider } from "./fake-git-provider.js";

const pullRequest = (overrides: Partial<PullRequest> = {}): PullRequest =>
  pullRequestSchema.parse({
    number: 1,
    title: "feat: login",
    body: "Closes #3",
    url: "https://git.example.test/pull/1",
    state: "open",
    headBranch: "feat/3-login",
    baseBranch: "main",
    headSha: "abc123",
    changedFiles: ["src/login.ts"],
    checks: "success",
    ...overrides,
  });

describe("FakeGitProvider", () => {
  it("returns pull requests and lists only open ones", async () => {
    const provider = new FakeGitProvider({
      pullRequests: [pullRequest(), pullRequest({ number: 2, state: "closed" })],
    });
    const fetched = await provider.getPullRequest(1);
    expect(fetched.ok && fetched.value.changedFiles).toEqual(["src/login.ts"]);
    const open = await provider.listOpenPullRequests();
    expect(open.ok && open.value.map((pr) => pr.number)).toEqual([1]);
  });

  it("merges an open pull request once and records it", async () => {
    const provider = new FakeGitProvider({ pullRequests: [pullRequest()] });
    const merged = await provider.mergePullRequest(1, "merge");
    expect(merged.ok).toBe(true);
    expect(provider.merges).toEqual([{ number: 1, method: "merge" }]);
    const again = await provider.mergePullRequest(1, "merge");
    expect(again.ok === false && again.error.kind).toBe("conflict");
    const fetched = await provider.getPullRequest(1);
    expect(fetched.ok && fetched.value.state).toBe("merged");
  });

  it("returns not_found for unknown pull requests", async () => {
    const provider = new FakeGitProvider();
    const fetched = await provider.getPullRequest(9);
    const merged = await provider.mergePullRequest(9, "squash");
    expect(fetched.ok === false && fetched.error.kind).toBe("not_found");
    expect(merged.ok === false && merged.error.kind).toBe("not_found");
  });

  it("reports branch protection", async () => {
    const provider = new FakeGitProvider({ protectedBranches: ["main"] });
    expect(await provider.isBranchProtected("main")).toEqual({ ok: true, value: true });
    expect(await provider.isBranchProtected("dev")).toEqual({ ok: true, value: false });
  });
});
