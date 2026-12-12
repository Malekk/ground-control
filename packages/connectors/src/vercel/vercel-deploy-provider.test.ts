import { SecretValue } from "@ground-control/core";
import { describe, expect, it } from "vitest";
import singleError from "./__fixtures__/get-deployment-error.json" with { type: "json" };
import list from "./__fixtures__/list-deployments.json" with { type: "json" };
import { VercelDeployProvider } from "./vercel-deploy-provider.js";

type Call = { url: URL; authorization: string | null };

const fakeFetch = (response: () => Response) => {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      authorization: new Headers(init?.headers).get("authorization"),
    });
    return response();
  }) as typeof fetch;
  return { fn, calls };
};

const provider = (fetchFn: typeof fetch, teamId?: string) =>
  new VercelDeployProvider({
    fetch: fetchFn,
    token: new SecretValue("vercel_token"),
    vercelProjectId: "prj_123",
    ...(teamId ? { teamId } : {}),
  });

describe("VercelDeployProvider", () => {
  it("finds the latest production deployment of a commit and maps its status", async () => {
    const { fn, calls } = fakeFetch(() => Response.json(list));
    const result = await provider(fn, "team_1").getDeploymentForCommit("abc123", "production");
    expect(result).toEqual({
      ok: true,
      value: {
        id: "dpl_prod",
        commitSha: "abc123",
        environment: "production",
        status: "pending",
        url: "https://app-xyz-acme.vercel.app",
        createdAt: new Date(1765533800000),
      },
    });
    const call = calls[0];
    expect(call?.url.pathname).toBe("/v7/deployments");
    expect(Object.fromEntries(call?.url.searchParams ?? [])).toEqual({
      projectId: "prj_123",
      sha: "abc123",
      limit: "20",
      target: "production",
      teamId: "team_1",
    });
    expect(call?.authorization).toBe("Bearer vercel_token");
  });

  it("returns the preview deployment when asked", async () => {
    const { fn } = fakeFetch(() => Response.json(list));
    const result = await provider(fn).getDeploymentForCommit("abc123", "preview");
    expect(result.ok && [result.value.id, result.value.status]).toEqual([
      "dpl_preview",
      "succeeded",
    ]);
  });

  it("returns not_found when no deployment matches the commit", async () => {
    const { fn } = fakeFetch(() => Response.json({ deployments: [] }));
    const result = await provider(fn).getDeploymentForCommit("zzz", "production");
    expect(result.ok === false && result.error.code).toBe("not_found");
  });

  it("reads a single deployment and maps ERROR to failed", async () => {
    const { fn, calls } = fakeFetch(() => Response.json(singleError));
    const result = await provider(fn).getDeployment("dpl_prod");
    expect(result.ok && result.value).toMatchObject({ status: "failed", commitSha: "abc123" });
    expect(calls[0]?.url.pathname).toBe("/v13/deployments/dpl_prod");
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [500, "unavailable"],
  ])("maps HTTP %i to %s", async (status, code) => {
    const { fn } = fakeFetch(() => new Response("{}", { status }));
    const result = await provider(fn).getDeployment("dpl_x");
    expect(result.ok === false && result.error.code).toBe(code);
  });

  it("maps 429 to rate_limited with retry-after", async () => {
    const { fn } = fakeFetch(
      () => new Response("{}", { status: 429, headers: { "retry-after": "30" } }),
    );
    const result = await provider(fn).getDeployment("dpl_x");
    expect(result.ok === false && result.error).toMatchObject({
      code: "rate_limited",
      retryAfterSeconds: 30,
    });
  });

  it("reports unreadable or unexpected responses and network failures", async () => {
    const odd = await provider(fakeFetch(() => Response.json({ nope: true })).fn).getDeployment(
      "d",
    );
    expect(odd.ok === false && odd.error.code).toBe("invalid_response");
    const down = provider((async () => Promise.reject(new Error("offline"))) as typeof fetch);
    const failed = await down.getDeployment("d");
    expect(failed.ok === false && failed.error.code).toBe("unavailable");
  });

  it("never exposes the token in errors", async () => {
    const { fn } = fakeFetch(() => new Response("{}", { status: 401 }));
    const result = await provider(fn).getDeployment("d");
    expect(JSON.stringify(result)).not.toContain("vercel_token");
  });
});
