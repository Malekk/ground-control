const REDACTED = "[secret]";

/**
 * Valeur secrète (token, clé d'API). Masquée dans les logs, `JSON.stringify` et
 * `console.log` : il faut appeler `reveal()` explicitement, côté serveur uniquement.
 */
export class SecretValue {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  /** Quatre derniers caractères, seule partie affichable dans l'interface (D-006). */
  lastFour(): string {
    return this.#value.slice(-4);
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return `SecretValue(${REDACTED})`;
  }
}
