import type { Logger } from "../connections/use-cases";

// Journal serveur minimal. Ne recevoir que des métadonnées : jamais de secret ni de contenu saisi.
export const serverLogger: Logger = {
  info: (message, context) => console.info(message, context ?? {}),
  warn: (message, context) => console.warn(message, context ?? {}),
};
