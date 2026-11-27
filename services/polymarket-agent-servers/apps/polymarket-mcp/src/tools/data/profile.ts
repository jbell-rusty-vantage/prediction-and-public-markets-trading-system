import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  getClosedPositions,
  getCurrentPositions,
  getPublicProfile,
  getTotalMarketsTraded,
  getTotalPositionValue,
  getTradesForUserOrMarkets,
  getUserActivity,
} from "polymarket-client";
import {
  closedPositionsInputSchema,
  currentPositionsInputSchema,
  publicProfileInputSchema,
  totalMarketsTradedInputSchema,
  totalPositionValueInputSchema,
  tradesForUserOrMarketsInputSchema,
  userActivityInputSchema,
} from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerDataProfileTools(server: McpServer): void {
  server.registerTool(
    "get_public_profile",
    {
      description: "Get public Polymarket profile metadata for a validated wallet address. Missing profiles return null.",
      inputSchema: publicProfileInputSchema,
    },
    async (input) => runTool((value) => getPublicProfile(publicProfileInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_current_positions",
    {
      description: "Get current public Polymarket positions for a validated wallet address.",
      inputSchema: currentPositionsInputSchema,
    },
    async (input) => runTool((value) => getCurrentPositions(currentPositionsInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_closed_positions",
    {
      description: "Get closed public Polymarket positions for a validated wallet address.",
      inputSchema: closedPositionsInputSchema,
    },
    async (input) => runTool((value) => getClosedPositions(closedPositionsInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_user_activity",
    {
      description: "Get public Polymarket activity events for a validated wallet address.",
      inputSchema: userActivityInputSchema,
    },
    async (input) => runTool((value) => getUserActivity(userActivityInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_total_position_value",
    {
      description: "Get the total public value of a user's Polymarket positions.",
      inputSchema: totalPositionValueInputSchema,
    },
    async (input) => runTool((value) => getTotalPositionValue(totalPositionValueInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_trades_for_user_or_markets",
    {
      description: "Get public Data API trades filtered by user, market, or event. This is distinct from authenticated CLOB trades.",
      inputSchema: tradesForUserOrMarketsInputSchema,
    },
    async (input) =>
      runTool((value) => getTradesForUserOrMarkets(tradesForUserOrMarketsInputSchema.parse(value)), input),
  );

  server.registerTool(
    "get_total_markets_traded",
    {
      description: "Get the total number of Polymarket markets traded by a validated wallet address.",
      inputSchema: totalMarketsTradedInputSchema,
    },
    async (input) => runTool((value) => getTotalMarketsTraded(totalMarketsTradedInputSchema.parse(value)), input),
  );
}
