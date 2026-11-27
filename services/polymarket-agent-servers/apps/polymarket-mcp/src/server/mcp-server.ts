import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerPolymarketTools } from "../tools/register.js";

export function createPolymarketMcpServer(): McpServer {
  const server = new McpServer({
    name: "polymarket-mcp",
    version: "0.1.0"
  });

  registerPolymarketTools(server);

  return server;
}
