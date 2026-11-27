import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runPolymarketDoctor } from "polymarket-client";
import { getConfig } from "polymarket-config";
import { z } from "zod";
import { toolText } from "./response.js";

export function registerHealthTools(server: McpServer): void {
  server.registerTool(
    "health_check",
    {
      description: "Run read-only Polymarket Gamma, Data, CLOB public, and CLOB authenticated health checks.",
      inputSchema: z.object({})
    },
    async () => {
      const report = await runPolymarketDoctor(getConfig());

      return toolText({ success: true, data: report });
    }
  );
}
