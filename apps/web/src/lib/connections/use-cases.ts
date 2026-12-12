import { err, ok, type Result } from "@ground-control/core";
import { addConnectionSchema, type ConnectionProvider } from "./form";
import { connectionErrorMessages } from "./messages";

// Cas d'usage des connexions d'un projet. Les dépendances sont injectées : testables sans base.

export type ConnectionErrorCode =
  | "invalid_secret_format"
  | "conflict"
  | "forbidden"
  | "not_found"
  | "unavailable";

export type ConnectionError = { code: ConnectionErrorCode; message: string };

/** Ce que voit le navigateur : jamais le secret, seulement ses 4 derniers caractères. */
export type ConnectionView = {
  id: string;
  provider: ConnectionProvider;
  label: string | null;
  secretHint: string;
  createdAt: string;
};

export type ConnectionRecord = Omit<ConnectionView, "createdAt"> & { createdAt: Date };

type GatewayError = { code: "conflict" | "forbidden" | "invalid_request" | "unavailable" };

export interface ConnectionGateway {
  /** Nom du projet s'il appartient à l'utilisateur, sinon `null`. */
  findProjectName(userId: string, projectId: string): Promise<string | null>;
  list(userId: string, projectId: string): Promise<ConnectionRecord[]>;
  create(input: {
    userId: string;
    projectId: string;
    provider: ConnectionProvider;
    label: string | null;
    secret: string;
  }): Promise<Result<{ connectionId: string }, GatewayError>>;
  remove(input: {
    userId: string;
    connectionId: string;
  }): Promise<Result<{ deleted: boolean }, GatewayError>>;
}

/** Journal applicatif ; ne reçoit que des métadonnées, jamais de secret. */
export interface Logger {
  info(message: string, context?: Record<string, string>): void;
  warn(message: string, context?: Record<string, string>): void;
}

const failure = (code: ConnectionErrorCode): ConnectionError => ({
  code,
  message: connectionErrorMessages[code],
});

export async function listProjectConnections(
  gateway: ConnectionGateway,
  userId: string,
  projectId: string,
): Promise<ConnectionView[]> {
  const rows = await gateway.list(userId, projectId);
  return rows.map((row) => ({
    id: row.id,
    provider: row.provider,
    label: row.label,
    secretHint: row.secretHint,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function addConnection(
  deps: { gateway: ConnectionGateway; logger: Logger },
  input: { userId: string; projectId: string; form: Record<string, unknown> },
): Promise<Result<ConnectionView[], ConnectionError>> {
  const parsed = addConnectionSchema.safeParse(input.form);
  if (!parsed.success) return err(failure("invalid_secret_format"));

  const { provider, label, secret } = parsed.data;
  const created = await deps.gateway.create({
    userId: input.userId,
    projectId: input.projectId,
    provider,
    label,
    secret,
  });
  if (!created.ok) {
    const code =
      created.error.code === "invalid_request" ? "invalid_secret_format" : created.error.code;
    deps.logger.warn("connection.add_failed", { projectId: input.projectId, provider, code });
    return err(failure(code));
  }
  deps.logger.info("connection.added", { projectId: input.projectId, provider });
  return ok(await listProjectConnections(deps.gateway, input.userId, input.projectId));
}

export async function removeConnection(
  deps: { gateway: ConnectionGateway; logger: Logger },
  input: { userId: string; projectId: string; connectionId: string },
): Promise<Result<ConnectionView[], ConnectionError>> {
  const removed = await deps.gateway.remove({
    userId: input.userId,
    connectionId: input.connectionId,
  });
  if (!removed.ok)
    return err(
      failure(removed.error.code === "invalid_request" ? "not_found" : removed.error.code),
    );
  if (!removed.value.deleted) return err(failure("not_found"));
  deps.logger.info("connection.removed", { projectId: input.projectId });
  return ok(await listProjectConnections(deps.gateway, input.userId, input.projectId));
}
