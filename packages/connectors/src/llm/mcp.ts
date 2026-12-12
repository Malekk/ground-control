import { createMCPClient, type MCPTransport } from "@ai-sdk/mcp";

/**
 * Fabrique minimale d'un client MCP (`@ai-sdk/mcp`), prête pour brancher des outils externes.
 * Le transport est injecté : HTTP en production (URL validée par l'appelant), faux transport en test.
 * Aucun serveur MCP n'est encore utilisé en V1.
 */
export async function connectMcpServer(transport: MCPTransport) {
  const client = await createMCPClient({ transport, protocolVersionDiscovery: false });
  return {
    /** Noms des outils exposés par le serveur. */
    async toolNames(): Promise<string[]> {
      const { tools } = await client.listTools();
      return tools.map((definition) => definition.name);
    },
    close: () => client.close(),
  };
}
