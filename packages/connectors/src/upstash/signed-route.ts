import {
  QSTASH_SIGNATURE_HEADER,
  type QStashSignatureVerifier,
  verifyQStashSignature,
} from "./qstash-signature.js";

export type SignedRouteHandler = (body: unknown) => Promise<Response>;

export type SignedRouteOptions = {
  verifier: QStashSignatureVerifier;
  /** Origine publique de l'application (`NEXT_PUBLIC_APP_URL`), pour reconstruire l'URL signée. */
  appUrl: string;
  handle: SignedRouteHandler;
};

/**
 * Gestionnaire de route (API Web standard) pour les appels QStash : la signature est vérifiée
 * sur le corps brut AVANT toute lecture ou tout traitement ; sinon 401 et rien n'est fait.
 */
export const createSignedRoute =
  ({ verifier, appUrl, handle }: SignedRouteOptions) =>
  async (request: Request): Promise<Response> => {
    const body = await request.text();
    const { pathname, search } = new URL(request.url);
    const verified = await verifyQStashSignature(verifier, {
      signature: request.headers.get(QSTASH_SIGNATURE_HEADER),
      body,
      url: new URL(`${pathname}${search}`, appUrl).toString(),
    });
    if (!verified.ok) return Response.json({ error: verified.error.code }, { status: 401 });

    let payload: unknown = {};
    if (body.trim().length > 0) {
      try {
        payload = JSON.parse(body);
      } catch {
        return Response.json({ error: "invalid_json" }, { status: 400 });
      }
    }
    return handle(payload);
  };
