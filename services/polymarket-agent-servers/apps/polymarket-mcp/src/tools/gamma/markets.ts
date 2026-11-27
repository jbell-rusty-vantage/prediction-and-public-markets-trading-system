import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getMarketById, getMarketBySlug, listMarkets } from "polymarket-client";
import { listMarketsInputSchema, marketByIdInputSchema, marketBySlugInputSchema } from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerGammaMarketTools(server: McpServer): void {
  server.registerTool(
    "list_markets",
    {
      description: "List Polymarket markets with conservative pagination and status/tag filters.",
      inputSchema: listMarketsInputSchema
    },
    async (input) => runTool((value) => listMarkets(listMarketsInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_market_by_id",
    {
      description: "Get a single Polymarket Gamma market by id.",
      inputSchema: marketByIdInputSchema
    },
    async (input) => runTool((value) => getMarketById(marketByIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_market_by_slug",
    {
      description: "Get a single Polymarket market by slug.",
      inputSchema: marketBySlugInputSchema
    },
    async (input) => runTool((value) => getMarketBySlug(marketBySlugInputSchema.parse(value)), input)
  );
}
