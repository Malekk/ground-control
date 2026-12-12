// Lecture sûre d'une erreur Postgres : on ne garde que le code SQLSTATE.
// Le message et le détail peuvent contenir les valeurs de la ligne (donc un secret) : jamais réutilisés.

export function pgErrorCode(error: unknown): string | null {
  let current: unknown = error;
  // Drizzle enveloppe l'erreur du pilote dans `cause`.
  for (let depth = 0; depth < 3 && typeof current === "object" && current !== null; depth++) {
    if ("code" in current && typeof current.code === "string") return current.code;
    current = "cause" in current ? current.cause : null;
  }
  return null;
}
