import { z } from "zod";
import { idSchema } from "./common.js";

/**
 * Événement du journal. La table `events` est en ajout seul : le domaine ne
 * propose donc aucune opération de modification ou de suppression.
 */
export const eventSchema = z.object({
  /** Identifiant séquentiel attribué par la base. */
  id: z.bigint(),
  projectId: idSchema,
  runId: idSchema.nullable(),
  type: z.string().trim().min(1),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.date(),
});
export type Event = z.infer<typeof eventSchema>;

/** Données nécessaires pour ajouter un événement au journal. */
export const newEventSchema = eventSchema
  .pick({ projectId: true, type: true, payload: true })
  .extend({
    runId: idSchema.nullable().default(null),
  });
export type NewEvent = z.input<typeof newEventSchema>;
