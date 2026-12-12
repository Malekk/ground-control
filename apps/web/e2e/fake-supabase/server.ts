// Faux serveur Supabase Auth (GoTrue) pour les tests de bout en bout.
// Il imite les seules routes utilisées par l'application et ne fait aucun appel réseau sortant :
// le « GitHub » de l'OAuth est simulé ici même, l'autorisation étant immédiate.
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const port = Number(process.env.FAKE_SUPABASE_PORT ?? 54329);

export const fakeUser = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "octocat@example.com",
  app_metadata: { provider: "github", providers: ["github"] },
  user_metadata: {
    user_name: "octocat",
    full_name: "The Octocat",
    avatar_url: "https://avatars.example.com/octocat.png",
  },
  identities: [],
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  is_anonymous: false,
};

type PendingCode = { challenge: string; method: string };
const pendingCodes = new Map<string, PendingCode>();
const activeAccessTokens = new Set<string>();
const activeRefreshTokens = new Set<string>();

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

/** JWT au format attendu par le client (signature factice : seul ce serveur le vérifie). */
function accessToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      sub: fakeUser.id,
      aud: "authenticated",
      role: "authenticated",
      email: fakeUser.email,
      iat: now,
      exp: now + 3600,
      session_id: randomUUID(),
    }),
  );
  return `${header}.${payload}.${base64url(randomUUID())}`;
}

function issueSession() {
  const access = accessToken();
  const refresh = randomUUID();
  activeAccessTokens.add(access);
  activeRefreshTokens.add(refresh);
  return {
    access_token: access,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: refresh,
    user: fakeUser,
  };
}

function verifierMatches(pending: PendingCode, verifier: string): boolean {
  if (pending.method.toLowerCase() === "plain") return pending.challenge === verifier;
  return createHash("sha256").update(verifier).digest("base64url") === pending.challenge;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
  });
  response.end(JSON.stringify(body));
}

function sendError(response: ServerResponse, status: number, code: string, message: string): void {
  sendJson(response, status, { code: status, error_code: code, msg: message });
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  const parsed: unknown = JSON.parse(text);
  return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
}

function bearer(request: IncomingMessage): string | null {
  const header = request.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://localhost:${port}`);
  const route = `${request.method} ${url.pathname}`;

  if (request.method === "OPTIONS") return sendJson(response, 204, {});

  // Autorisation OAuth : on simule un utilisateur GitHub qui accepte immédiatement.
  if (route === "GET /auth/v1/authorize") {
    const redirectTo = url.searchParams.get("redirect_to");
    const challenge = url.searchParams.get("code_challenge");
    if (url.searchParams.get("provider") !== "github" || !redirectTo || !challenge) {
      return sendError(response, 400, "validation_failed", "invalid authorize request");
    }
    const code = randomUUID();
    pendingCodes.set(code, {
      challenge,
      method: url.searchParams.get("code_challenge_method") ?? "s256",
    });
    const target = new URL(redirectTo);
    target.searchParams.set("code", code);
    response.writeHead(302, { location: target.toString() });
    return response.end();
  }

  if (route === "POST /auth/v1/token") {
    const body = await readJson(request);
    const grantType = url.searchParams.get("grant_type");
    if (grantType === "pkce") {
      const code = typeof body.auth_code === "string" ? body.auth_code : "";
      const verifier = typeof body.code_verifier === "string" ? body.code_verifier : "";
      const pending = pendingCodes.get(code);
      pendingCodes.delete(code);
      if (!pending || !verifierMatches(pending, verifier)) {
        return sendError(response, 400, "flow_state_not_found", "invalid flow state");
      }
      return sendJson(response, 200, issueSession());
    }
    if (grantType === "refresh_token") {
      const refresh = typeof body.refresh_token === "string" ? body.refresh_token : "";
      if (!activeRefreshTokens.delete(refresh)) {
        return sendError(response, 400, "refresh_token_not_found", "invalid refresh token");
      }
      return sendJson(response, 200, issueSession());
    }
    return sendError(response, 400, "unsupported_grant_type", "unsupported grant type");
  }

  if (route === "GET /auth/v1/user") {
    const token = bearer(request);
    if (!token || !activeAccessTokens.has(token)) {
      return sendError(response, 403, "bad_jwt", "invalid JWT");
    }
    return sendJson(response, 200, fakeUser);
  }

  if (route === "POST /auth/v1/logout") {
    const token = bearer(request);
    if (token) activeAccessTokens.delete(token);
    response.writeHead(204);
    return response.end();
  }

  if (route === "GET /health") return sendJson(response, 200, { ok: true });

  return sendError(response, 404, "not_found", `unexpected route ${route}`);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Faux Supabase Auth sur http://127.0.0.1:${port}`);
});
