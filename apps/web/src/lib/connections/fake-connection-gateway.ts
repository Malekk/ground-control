import { err, ok } from "@ground-control/core";
import type { ConnectionGateway, ConnectionRecord } from "./use-cases";

type StoredConnection = ConnectionRecord & { projectId: string; ownerId: string; secret: string };

/**
 * Passerelle en mémoire (tests unitaires et mode e2e) : imite les fonctions SQL du coffre,
 * y compris le contrôle du propriétaire et l'unicité par fournisseur.
 */
export function createFakeConnectionGateway(
  owners: Record<string, string>,
  projectNames: Record<string, string> = {},
) {
  const connections = new Map<string, StoredConnection>();

  const gateway: ConnectionGateway = {
    async findProjectName(userId, projectId) {
      return owners[projectId] === userId ? (projectNames[projectId] ?? "Projet") : null;
    },
    async list(userId, projectId) {
      if (owners[projectId] !== userId) return [];
      return [...connections.values()]
        .filter((connection) => connection.projectId === projectId)
        .map(({ id, provider, label, secretHint, createdAt }) => ({
          id,
          provider,
          label,
          secretHint,
          createdAt,
        }));
    },
    async create({ userId, projectId, provider, label, secret }) {
      if (owners[projectId] !== userId) return err({ code: "forbidden" });
      const exists = [...connections.values()].some(
        (connection) => connection.projectId === projectId && connection.provider === provider,
      );
      if (exists) return err({ code: "conflict" });
      const id = crypto.randomUUID();
      connections.set(id, {
        id,
        projectId,
        ownerId: userId,
        provider,
        label,
        secret,
        secretHint: secret.slice(-4),
        createdAt: new Date(),
      });
      return ok({ connectionId: id });
    },
    async remove({ userId, connectionId }) {
      const connection = connections.get(connectionId);
      if (!connection || connection.ownerId !== userId) return ok({ deleted: false });
      connections.delete(connectionId);
      return ok({ deleted: true });
    },
  };

  return { gateway, connections };
}
