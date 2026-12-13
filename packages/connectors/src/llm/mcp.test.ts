import type { MCPTransport } from "@ai-sdk/mcp";
import { describe, expect, it } from "vitest";
import { connectMcpServer } from "./mcp";

type JsonRpcRequest = { jsonrpc: "2.0"; id?: number | string; method: string };

/** Faux serveur MCP en mémoire : répond à l'initialisation et à la liste des outils. */
function fakeTransport(): MCPTransport & { methods: string[] } {
  const methods: string[] = [];
  const transport: MCPTransport & { methods: string[] } = {
    methods,
    async start() {},
    async close() {
      transport.onclose?.();
    },
    async send(message) {
      const request = message as JsonRpcRequest;
      methods.push(request.method);
      if (request.id === undefined) return;
      const result =
        request.method === "initialize"
          ? {
              protocolVersion: "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: "fake", version: "1.0.0" },
            }
          : request.method === "tools/list"
            ? {
                tools: [
                  {
                    name: "search_docs",
                    description: "Recherche",
                    inputSchema: { type: "object" },
                  },
                ],
              }
            : {};
      queueMicrotask(() => transport.onmessage?.({ jsonrpc: "2.0", id: request.id ?? 0, result }));
    },
  };
  return transport;
}

describe("connectMcpServer", () => {
  it("lists the tools of a server through the injected transport", async () => {
    const transport = fakeTransport();
    const client = await connectMcpServer(transport);
    expect(await client.toolNames()).toEqual(["search_docs"]);
    await client.close();
    expect(transport.methods).toContain("initialize");
    expect(transport.methods).toContain("tools/list");
  });
});
