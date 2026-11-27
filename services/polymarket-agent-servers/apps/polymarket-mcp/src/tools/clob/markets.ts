import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getMarketByToken } from "polymarket-client";
import { marketByTokenInputSchema } from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerClobMarketTools(server: McpServer): void {
  server.registerTool(
    "get_market_by_token",
    {
      description: "Get the Polymarket market associated with a CLOB token id.",
      inputSchema: marketByTokenInputSchema
    },
    async (input) => runTool((value) => getMarketByToken(marketByTokenInputSchema.parse(value)), input)
  );
}
