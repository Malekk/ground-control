import { err, ok, type Result } from "@ground-control/core";

/** Sous-ensemble du `Receiver` de `@upstash/qstash` (injecté, factice en test). */
export type QStashSignatureVerifier = {
  verify(request: { signature: string; body: string; url: string }): Promise<boolean>;
};

export type SignatureError =
  | { code: "missing_signature"; message: string }
  | { code: "invalid_signature"; message: string };

export const QSTASH_SIGNATURE_HEADER = "upstash-signature";

/**
 * Vérifie la signature d'un appel QStash (clés courante et suivante, gérées par le Receiver).
 * `url` doit être l'URL publique publiée, construite depuis l'origine configurée, jamais
 * `request.url` (qui diffère derrière un proxy).
 */
export const verifyQStashSignature = async (
  verifier: QStashSignatureVerifier,
  input: { signature: string | null; body: string; url: string },
): Promise<Result<void, SignatureError>> => {
  if (!input.signature) {
    return err({ code: "missing_signature", message: "en-tête Upstash-Signature absent" });
  }
  try {
    const valid = await verifier.verify({
      signature: input.signature,
      body: input.body,
      url: input.url,
    });
    return valid ? ok(undefined) : err(invalid());
  } catch {
    return err(invalid());
  }
};

const invalid = (): SignatureError => ({
  code: "invalid_signature",
  message: "signature QStash invalide",
});
