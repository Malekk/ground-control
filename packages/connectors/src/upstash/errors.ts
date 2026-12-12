import { type ProviderError, providerError } from "@ground-control/core";

/**
 * Convertit une exception d'un client Upstash en erreur typée. Le message d'origine n'est
 * pas repris : il peut contenir l'URL de la base ou des détails de requête.
 */
export const upstashUnavailable = (service: "Redis" | "QStash"): ProviderError =>
  providerError("unavailable", `Upstash ${service} ne répond pas`);
