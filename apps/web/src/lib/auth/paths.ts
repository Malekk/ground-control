// Règles de routage liées à l'authentification. Fonctions pures, sans dépendance à Next.js.

export const LOGIN_PATH = "/login";
export const DEFAULT_AFTER_LOGIN_PATH = "/projects";

// Pages accessibles sans être connecté. Les routes API publiques vérifient leur propre signature.
const PUBLIC_EXACT_PATHS = new Set(["/", LOGIN_PATH]);
const PUBLIC_PATH_PREFIXES = ["/auth/", "/api/webhooks/", "/api/qstash/", "/api/cron/"];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  return PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Ne garde qu'un chemin relatif interne, pour éviter toute redirection ouverte
 * (`//evil.example`, `https://…`, `/\evil`…). Sinon, renvoie la page par défaut.
 */
export function sanitizeRedirectPath(candidate: string | null | undefined): string {
  if (!candidate?.startsWith("/")) return DEFAULT_AFTER_LOGIN_PATH;
  if (candidate.startsWith("//") || candidate.includes("\\")) return DEFAULT_AFTER_LOGIN_PATH;
  // Les caractères de contrôle peuvent être retirés par le navigateur et ouvrir une faille.
  for (const char of candidate) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return DEFAULT_AFTER_LOGIN_PATH;
  }
  if (candidate === LOGIN_PATH || candidate.startsWith(`${LOGIN_PATH}?`)) {
    return DEFAULT_AFTER_LOGIN_PATH;
  }
  return candidate;
}

/** URL de la page de connexion, qui ramènera ensuite vers la page demandée. */
export function loginUrlFor(pathname: string, search = ""): string {
  const next = sanitizeRedirectPath(`${pathname}${search}`);
  return `${LOGIN_PATH}?${new URLSearchParams({ next }).toString()}`;
}

export type AccessDecision = { type: "allow" } | { type: "redirect"; to: string };

/** Décision du proxy pour une requête, selon la présence d'une session valide. */
export function decideAccess(pathname: string, search: string, signedIn: boolean): AccessDecision {
  if (!signedIn && !isPublicPath(pathname)) {
    return { type: "redirect", to: loginUrlFor(pathname, search) };
  }
  if (signedIn && pathname === LOGIN_PATH) {
    return { type: "redirect", to: DEFAULT_AFTER_LOGIN_PATH };
  }
  return { type: "allow" };
}
