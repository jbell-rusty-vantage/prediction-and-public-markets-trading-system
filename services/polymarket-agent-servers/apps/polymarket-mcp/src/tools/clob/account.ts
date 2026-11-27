import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  deriveApiCredentials,
  getAllowances,
  getBalance,
  getSingleOrder,
  getTrades,
  getUserOrders,
  sendHeartbeat,
  validateAuth
} from "polymarket-client";
import {
  balanceAllowanceInputSchema,
  deriveApiCredentialsInputSchema,
  getAuthenticatedTradesInputSchema,
  getSingleOrderInputSchema,
  getUserOrdersInputSchema,
  sendHeartbeatInputSchema,
  validateAuthInputSchema
} from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerClobAccountTools(server: McpServer): void {
  server.registerTool(
    "validate_auth",
    {
      description: "Validate configured authenticated CLOB read credentials without returning secrets.",
      inputSchema: validateAuthInputSchema
    },
    async (input) => runTool((value) => validateAuth(validateAuthInputSchema.parse(value)), input)
  );

  server.registerTool(
    "derive_api_credentials",
    {
      description: "Derive Polymarket CLOB API credentials using L1 auth and return redacted setup metadata only.",
      inputSchema: deriveApiCredentialsInputSchema
    },
    async (input) =>
      runTool((value) => deriveApiCredentials(deriveApiCredentialsInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_user_orders",
    {
      description: "Fetch authenticated CLOB open orders for the configured account.",
      inputSchema: getUserOrdersInputSchema
    },
    async (input) => runTool((value) => getUserOrders(getUserOrdersInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_single_order",
    {
      description: "Fetch one authenticated CLOB order by order id for the configured account.",
      inputSchema: getSingleOrderInputSchema
    },
    async (input) => runTool((value) => getSingleOrder(getSingleOrderInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_trades",
    {
      description: "Fetch authenticated CLOB trades for the configured account with optional filters.",
      inputSchema: getAuthenticatedTradesInputSchema
    },
    async (input) =>
      runTool((value) => getTrades(getAuthenticatedTradesInputSchema.parse(value)), input)
  );

  server.registerTool(
    "send_heartbeat",
    {
      description: "Send one authenticated CLOB heartbeat for the configured account. This does not start a loop.",
      inputSchema: sendHeartbeatInputSchema
    },
    async (input) => runTool((value) => sendHeartbeat(sendHeartbeatInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_balance",
    {
      description: "Read authenticated CLOB balance information for collateral or conditional assets.",
      inputSchema: balanceAllowanceInputSchema
    },
    async (input) => runTool((value) => getBalance(balanceAllowanceInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_allowances",
    {
      description: "Read authenticated CLOB allowance information for collateral or conditional assets.",
      inputSchema: balanceAllowanceInputSchema
    },
    async (input) => runTool((value) => getAllowances(balanceAllowanceInputSchema.parse(value)), input)
  );
}
