import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerClobAccountTools } from "./clob/account.js";
import { registerClobBuilderTools } from "./clob/builder.js";
import { registerClobExecutionTools } from "./clob/execution.js";
import { registerClobMarketTools } from "./clob/markets.js";
import { registerClobPublicMarketDataTools } from "./clob/public-market-data.js";
import { registerDataProfileTools } from "./data/profile.js";
import { registerGammaEventTools } from "./gamma/events.js";
import { registerGammaMarketTools } from "./gamma/markets.js";
import { registerGammaSearchTools } from "./gamma/search.js";
import { registerHealthTools } from "./health.js";

export function registerPolymarketTools(server: McpServer): void {
  registerHealthTools(server);
  registerGammaSearchTools(server);
  registerGammaEventTools(server);
  registerGammaMarketTools(server);
  registerDataProfileTools(server);
  registerClobMarketTools(server);
  registerClobPublicMarketDataTools(server);
  registerClobAccountTools(server);
  registerClobExecutionTools(server);
  registerClobBuilderTools(server);
}
