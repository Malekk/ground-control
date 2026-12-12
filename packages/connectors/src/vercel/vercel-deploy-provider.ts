import {
  type Deployment,
  type DeploymentEnvironment,
  type DeploymentStatus,
  type DeployProvider,
  err,
  ok,
  type ProviderError,
  providerError,
  type Result,
  type SecretValue,
} from "@ground-control/core";
import { z } from "zod";

export const VERCEL_API_URL = "https://api.vercel.com";

export type VercelDeployProviderOptions = {
  /** `fetch` injecté : le vrai en production, un faux en test. */
  fetch: typeof fetch;
  token: SecretValue;
  /** Identifiant (ou nom) du projet Vercel du produit, saisi dans les réglages (D-024). */
  vercelProjectId: string;
  teamId?: string;
};

const vercelStateSchema = z.enum([
  "BLOCKED",
  "BUILDING",
  "CANCELED",
  "DELETED",
  "ERROR",
  "INITIALIZING",
  "QUEUED",
  "READY",
]);
type VercelState = z.infer<typeof vercelStateSchema>;

/** `building | ready | error | canceled` → en cours / réussi / échoué (D-024). */
const STATUS_BY_STATE: Record<VercelState, DeploymentStatus> = {
  BLOCKED: "pending",
  BUILDING: "pending",
  INITIALIZING: "pending",
  QUEUED: "pending",
  READY: "succeeded",
  ERROR: "failed",
  CANCELED: "cancelled",
  DELETED: "cancelled",
};

const gitShaFields = {
  meta: z.record(z.string(), z.unknown()).nullish(),
  gitSource: z.object({ sha: z.string().nullish() }).loose().nullish(),
};

const listItemSchema = z.object({
  uid: z.string().min(1),
  url: z.string().nullish(),
  readyState: vercelStateSchema.optional(),
  state: vercelStateSchema.optional(),
  target: z.string().nullish(),
  created: z.number(),
  ...gitShaFields,
});
const listResponseSchema = z.object({ deployments: z.array(listItemSchema) });

const singleResponseSchema = z.object({
  id: z.string().min(1),
  url: z.string().nullish(),
  readyState: vercelStateSchema,
  target: z.string().nullish(),
  createdAt: z.number(),
  ...gitShaFields,
});

type RawDeployment = {
  id: string;
  url?: string | null | undefined;
  state: VercelState;
  target?: string | null | undefined;
  createdAt: number;
  commitSha: string;
};

const commitShaOf = (
  raw: z.infer<typeof listItemSchema> | z.infer<typeof singleResponseSchema>,
) => {
  const fromMeta = raw.meta?.githubCommitSha;
  return typeof fromMeta === "string" ? fromMeta : (raw.gitSource?.sha ?? "");
};

const toDeployment = (raw: RawDeployment): Deployment => ({
  id: raw.id,
  commitSha: raw.commitSha,
  environment: raw.target === "production" ? "production" : "preview",
  status: STATUS_BY_STATE[raw.state],
  url: raw.url ? (raw.url.startsWith("http") ? raw.url : `https://${raw.url}`) : null,
  createdAt: new Date(raw.createdAt),
});

/** Adaptateur `DeployProvider` pour l'API REST Vercel, sans webhook (D-024). */
export class VercelDeployProvider implements DeployProvider {
  constructor(private readonly options: VercelDeployProviderOptions) {}

  async getDeployment(id: string): Promise<Result<Deployment, ProviderError>> {
    const body = await this.get(`/v13/deployments/${encodeURIComponent(id)}`, {
      withGitRepoInfo: "true",
    });
    if (!body.ok) return body;
    const parsed = singleResponseSchema.safeParse(body.value);
    if (!parsed.success) return err(providerError("invalid_response", "réponse Vercel inattendue"));
    const raw = parsed.data;
    return ok(toDeployment({ ...raw, state: raw.readyState, commitSha: commitShaOf(raw) }));
  }

  async getDeploymentForCommit(
    commitSha: string,
    environment: DeploymentEnvironment,
  ): Promise<Result<Deployment, ProviderError>> {
    const body = await this.get("/v7/deployments", {
      projectId: this.options.vercelProjectId,
      sha: commitSha,
      limit: "20",
      ...(environment === "production" ? { target: "production" } : {}),
    });
    if (!body.ok) return body;
    const parsed = listResponseSchema.safeParse(body.value);
    if (!parsed.success) return err(providerError("invalid_response", "réponse Vercel inattendue"));
    const latest = parsed.data.deployments
      .map((item) => {
        const state = item.readyState ?? item.state;
        return state
          ? toDeployment({
              id: item.uid,
              url: item.url,
              state,
              target: item.target,
              createdAt: item.created,
              commitSha: commitShaOf(item) || commitSha,
            })
          : null;
      })
      .filter(
        (d): d is Deployment =>
          d !== null && d.environment === environment && d.commitSha === commitSha,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return latest
      ? ok(latest)
      : err(providerError("not_found", `aucun déploiement ${environment} pour ${commitSha}`));
  }

  private async get(
    path: string,
    query: Record<string, string>,
  ): Promise<Result<unknown, ProviderError>> {
    const url = new URL(path, VERCEL_API_URL);
    for (const [key, value] of Object.entries({ ...query, ...this.teamQuery() })) {
      url.searchParams.set(key, value);
    }
    let response: Response;
    try {
      response = await this.options.fetch(url, {
        headers: { Authorization: `Bearer ${this.options.token.reveal()}` },
      });
    } catch {
      return err(providerError("unavailable", "Vercel ne répond pas"));
    }
    if (!response.ok) return err(httpError(response));
    try {
      return ok(await response.json());
    } catch {
      return err(providerError("invalid_response", "réponse Vercel illisible"));
    }
  }

  private teamQuery(): Record<string, string> {
    return this.options.teamId ? { teamId: this.options.teamId } : {};
  }
}

const httpError = (response: Response): ProviderError => {
  switch (response.status) {
    case 401:
      return providerError("unauthorized", "token Vercel refusé");
    case 403:
      return providerError("forbidden", "token Vercel sans accès à ce projet");
    case 404:
      return providerError("not_found", "projet ou déploiement Vercel introuvable");
    case 429: {
      const retryAfter = Number(response.headers.get("retry-after"));
      return providerError(
        "rate_limited",
        "limite de l'API Vercel atteinte",
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      );
    }
    default:
      return providerError("unavailable", `Vercel a répondu ${response.status}`);
  }
};
