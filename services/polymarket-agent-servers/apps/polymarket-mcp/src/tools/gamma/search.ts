import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { searchPolymarket } from "polymarket-client";
import { searchPolymarketInputSchema } from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerGammaSearchTools(server: McpServer): void {
  server.registerTool(
    "search_polymarket",
    {
      description: "Search Polymarket events and markets through the read-only Gamma public search API.",
      inputSchema: searchPolymarketInputSchema
    },
    async (input) => runTool((value) => searchPolymarket(searchPolymarketInputSchema.parse(value)), input)
  );
}
