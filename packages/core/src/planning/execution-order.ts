import type { TicketStatus } from "../domain/ticket.js";
import type { PlannedTicketKey } from "./plan.js";

export type DependencyNode = { key: PlannedTicketKey; dependsOn: PlannedTicketKey[] };

export type ExecutionOrderResult =
  | { ok: true; order: PlannedTicketKey[] }
  | { ok: false; cycle: PlannedTicketKey[] };

/**
 * Tri topologique (Kahn) : un ticket vient après toutes ses dépendances.
 * À égalité, l'ordre d'origine est conservé, pour un résultat déterministe.
 * Les dépendances inconnues sont ignorées ici (elles sont signalées par `validatePlan`).
 */
export const computeExecutionOrder = (nodes: DependencyNode[]): ExecutionOrderResult => {
  const keys = new Set(nodes.map((node) => node.key));
  const remaining = new Map(
    nodes.map((node) => [node.key, new Set(node.dependsOn.filter((dep) => keys.has(dep)))]),
  );
  const order: PlannedTicketKey[] = [];

  while (remaining.size > 0) {
    const ready = nodes.find((node) => remaining.get(node.key)?.size === 0);
    if (!ready) return { ok: false, cycle: findCycle(remaining) };
    remaining.delete(ready.key);
    for (const deps of remaining.values()) deps.delete(ready.key);
    order.push(ready.key);
  }
  return { ok: true, order };
};

/**
 * Regroupe les tickets en vagues : la vague N ne contient que des tickets dont toutes les
 * dépendances sont dans les vagues précédentes. `order` doit être un ordre topologique valide.
 */
export const computeExecutionWaves = (
  nodes: DependencyNode[],
  order: PlannedTicketKey[],
): PlannedTicketKey[][] => {
  const dependencies = new Map(nodes.map((node) => [node.key, node.dependsOn]));
  const waveOf = new Map<PlannedTicketKey, number>();
  const waves: PlannedTicketKey[][] = [];
  for (const key of order) {
    const depWaves = (dependencies.get(key) ?? []).map((dep) => waveOf.get(dep) ?? -1);
    const wave = Math.max(-1, ...depWaves) + 1;
    waveOf.set(key, wave);
    const current = waves[wave];
    if (current) current.push(key);
    else waves[wave] = [key];
  }
  return waves;
};

/** Un ticket est lançable quand toutes ses dépendances sont `done` (D-021). */
export const isRunnable = (
  ticket: Pick<DependencyNode, "dependsOn">,
  statuses: ReadonlyMap<PlannedTicketKey, TicketStatus>,
): boolean => ticket.dependsOn.every((dependency) => statuses.get(dependency) === "done");

/** Trouve un cycle parmi des nœuds dont aucun n'est prêt (chacun a au moins une dépendance). */
const findCycle = (graph: Map<PlannedTicketKey, Set<PlannedTicketKey>>): PlannedTicketKey[] => {
  const [start] = graph.keys();
  if (start === undefined) return [];
  const path: PlannedTicketKey[] = [];
  const positions = new Map<PlannedTicketKey, number>();
  let current: PlannedTicketKey | undefined = start;
  while (current !== undefined && !positions.has(current)) {
    positions.set(current, path.length);
    path.push(current);
    const [next]: PlannedTicketKey[] = [...(graph.get(current) ?? [])];
    current = next;
  }
  if (current === undefined) return path;
  return [...path.slice(positions.get(current)), current];
};
