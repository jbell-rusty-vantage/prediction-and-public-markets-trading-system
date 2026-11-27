import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getEventById, getEventBySlug, listEvents } from "polymarket-client";
import { eventByIdInputSchema, eventBySlugInputSchema, listEventsInputSchema } from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerGammaEventTools(server: McpServer): void {
  server.registerTool(
    "list_events",
    {
      description: "List Polymarket events with conservative pagination and status/tag filters.",
      inputSchema: listEventsInputSchema
    },
    async (input) => runTool((value) => listEvents(listEventsInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_event_by_id",
    {
      description: "Get a single Polymarket event by Gamma event id.",
      inputSchema: eventByIdInputSchema
    },
    async (input) => runTool((value) => getEventById(eventByIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_event_by_slug",
    {
      description: "Get a single Polymarket event by slug.",
      inputSchema: eventBySlugInputSchema
    },
    async (input) => runTool((value) => getEventBySlug(eventBySlugInputSchema.parse(value)), input)
  );
}
