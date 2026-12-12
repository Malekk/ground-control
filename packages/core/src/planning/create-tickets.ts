import type { ProviderError } from "../domain/provider-error.js";
import type { ExternalTicket, TicketProvider } from "../ports/ticket-provider.js";
import { err, ok, type Result } from "../result.js";
import type { PlannedTicket, PlannedTicketKey } from "./plan.js";
import type { ApprovedPlan } from "./review-plan.js";

export type CreatedTicket = { key: PlannedTicketKey; ticket: ExternalTicket };

export type CreateTicketsError = {
  code: "provider_error";
  message: string;
  key: PlannedTicketKey;
  error: ProviderError;
  /** Tickets déjà créés avant l'échec, pour reprendre ou journaliser. */
  created: CreatedTicket[];
};

export const riskLabel = (ticket: PlannedTicket): string => `risk:${ticket.risk}`;

/** Libellé qui marque les tickets gérés par Ground Control ; les autres sont ignorés (D-020). */
export const GROUND_CONTROL_LABEL = "ground-control";

/** Corps du ticket : description, critères de fin à cocher, fichiers, dépendances. */
export const renderTicketBody = (ticket: PlannedTicket, dependencies: ExternalTicket[]): string => {
  const sections = [
    ticket.description,
    `## Critères de fin\n${ticket.acceptanceCriteria.map((c) => `- [ ] ${c}`).join("\n")}`,
  ];
  if (ticket.files.length > 0) {
    sections.push(`## Fichiers concernés\n${ticket.files.map((f) => `- \`${f}\``).join("\n")}`);
  }
  sections.push(`Risque : ${ticket.risk}`);
  if (dependencies.length > 0) {
    sections.push(`Dépend de ${dependencies.map((d) => `#${d.externalId}`).join(", ")}.`);
  }
  return sections.join("\n\n");
};

/**
 * Crée les tickets d'un plan approuvé, dans l'ordre d'exécution, pour que chaque
 * ticket puisse référencer ses dépendances déjà créées. S'arrête à la première erreur.
 */
export const createTicketsFromPlan = async (
  plan: ApprovedPlan,
  provider: TicketProvider,
  extraLabels: string[] = [],
): Promise<Result<CreatedTicket[], CreateTicketsError>> => {
  const byKey = new Map(plan.tickets.map((ticket) => [ticket.key, ticket]));
  const createdByKey = new Map<PlannedTicketKey, ExternalTicket>();
  const created: CreatedTicket[] = [];

  for (const key of plan.executionOrder) {
    const planned = byKey.get(key);
    if (!planned) continue;
    const dependencies = planned.dependsOn
      .map((dep) => createdByKey.get(dep))
      .filter((ticket): ticket is ExternalTicket => ticket !== undefined);
    const result = await provider.createTicket({
      title: planned.title,
      body: renderTicketBody(planned, dependencies),
      labels: [...new Set([GROUND_CONTROL_LABEL, ...extraLabels, riskLabel(planned)])],
    });
    if (!result.ok) {
      return err({
        code: "provider_error",
        message: `création du ticket ${key} impossible : ${result.error.message}`,
        key,
        error: result.error,
        created: [...created],
      });
    }
    createdByKey.set(key, result.value);
    created.push({ key, ticket: result.value });
  }
  return ok(created);
};
