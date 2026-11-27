import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  createBuilderApiKey,
  getBuilderApiKeys,
  getBuilderFeeRates,
  getBuilderStatus,
  getBuilderTrades,
  normalizePolymarketError,
  revokeBuilderApiKey,
} from "polymarket-client";
import { getConfig } from "polymarket-config";
import { emptyInputSchema, getBuilderTradesInputSchema } from "polymarket-schemas";
import { runTool, toolText, type ToolTextResult } from "../response.js";

type ElicitationResponse = {
  action?: "accept" | "decline" | "cancel";
  content?: Record<string, unknown>;
};

const builderKeyApprovalSchema = {
  type: "object",
  properties: {
    approve: {
      type: "boolean",
      title: "Approve",
      description: "Must be true to execute the builder key operation.",
      default: false
    },
    typed_confirmation: {
      type: "string",
      title: "Typed Confirmation",
      description: "Type the required phrase exactly."
    },
    notes: {
      type: "string",
      title: "Notes",
      description: "Optional notes for this approval."
    }
  },
  required: ["approve", "typed_confirmation"]
} as const;

async function requestBuilderKeyApproval(
  ctx: unknown,
  message: string,
  requiredConfirmation: "APPROVE BUILDER KEY CREATE" | "APPROVE BUILDER KEY REVOKE"
): Promise<ElicitationResponse> {
  const maybeContext = ctx as {
    mcpReq?: {
      elicitInput?: (params: {
        mode: "form";
        message: string;
        requestedSchema: typeof builderKeyApprovalSchema;
      }) => Promise<ElicitationResponse>;
    };
  };

  if (typeof maybeContext.mcpReq?.elicitInput !== "function") {
    throw new Error("MCP elicitation is unsupported by this client or SDK context.");
  }

  return maybeContext.mcpReq.elicitInput({
    mode: "form",
    message: `${message}\n\nRequired confirmation: ${requiredConfirmation}`,
    requestedSchema: builderKeyApprovalSchema
  });
}

function acceptedBuilderKeyContent(response: ElicitationResponse, requiredConfirmation: string): boolean {
  const content = response.content;
  return response.action === "accept" && content?.approve === true && content.typed_confirmation === requiredConfirmation;
}

function nonExecuted(status: "declined" | "canceled" | "failed", error?: unknown): ToolTextResult {
  return toolText({
    success: true,
    data: {
      approval_required: true,
      approval_status: status,
      executed: false,
      error: error === undefined ? undefined : normalizePolymarketError(error)
    }
  });
}

export function registerClobBuilderTools(server: McpServer): void {
  server.registerTool(
    "get_builder_status",
    {
      description: "Return a local builder-attribution configuration snapshot without network calls.",
      inputSchema: emptyInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool(() => getBuilderStatus(), input)
  );

  server.registerTool(
    "get_builder_trades",
    {
      description: "Fetch authenticated builder-attributed trades for the configured POLYMARKET_BUILDER_CODE.",
      inputSchema: getBuilderTradesInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => getBuilderTrades(getBuilderTradesInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_builder_fee_rates",
    {
      description: "Return cached builder fee rates known to the client.",
      inputSchema: emptyInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool(() => getBuilderFeeRates(), input)
  );

  server.registerTool(
    "create_builder_api_key",
    {
      description: "Create a builder API key only after explicit approval and BUILDER_KEY_OPS_ENABLED=true.",
      inputSchema: emptyInputSchema,
      annotations: { destructiveHint: true }
    },
    handleCreateBuilderApiKeyTool
  );

  server.registerTool(
    "cursor_create_builder_api_key",
    {
      description:
        "Cursor-specific builder API key creation for clients without MCP elicitation. Requires prior chat confirmation and BUILDER_KEY_OPS_ENABLED=true.",
      inputSchema: emptyInputSchema,
      annotations: { destructiveHint: true }
    },
    handleCursorCreateBuilderApiKeyTool
  );

  server.registerTool(
    "get_builder_api_keys",
    {
      description: "List redacted builder API key metadata. Requires BUILDER_KEY_OPS_ENABLED=true.",
      inputSchema: emptyInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool(() => getBuilderApiKeys(), input)
  );

  server.registerTool(
    "revoke_builder_api_key",
    {
      description: "Revoke the active builder API key only after explicit approval and BUILDER_KEY_OPS_ENABLED=true.",
      inputSchema: emptyInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    handleRevokeBuilderApiKeyTool
  );

  server.registerTool(
    "cursor_revoke_builder_api_key",
    {
      description:
        "Cursor-specific builder API key revocation for clients without MCP elicitation. Requires prior chat confirmation and BUILDER_KEY_OPS_ENABLED=true.",
      inputSchema: emptyInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    handleCursorRevokeBuilderApiKeyTool
  );
}

export async function handleCreateBuilderApiKeyTool(_input: unknown, ctx: unknown): Promise<ToolTextResult> {
  try {
    const approval = await requestBuilderKeyApproval(
      ctx,
      "Approve creating a new Polymarket builder API key? Secret values will not be returned.",
      "APPROVE BUILDER KEY CREATE"
    );
    if (approval.action === "decline") return nonExecuted("declined");
    if (approval.action === "cancel") return nonExecuted("canceled");
    if (!acceptedBuilderKeyContent(approval, "APPROVE BUILDER KEY CREATE")) {
      return nonExecuted("failed", new Error("Approval content was malformed or did not include the exact typed confirmation."));
    }
    return toolText({ success: true, data: await createBuilderApiKey(getConfig()) });
  } catch (error) {
    return nonExecuted("failed", error);
  }
}

export async function handleCursorCreateBuilderApiKeyTool(): Promise<ToolTextResult> {
  return toolText({ success: true, data: await createBuilderApiKey(getConfig()) });
}

export async function handleRevokeBuilderApiKeyTool(_input: unknown, ctx: unknown): Promise<ToolTextResult> {
  try {
    const approval = await requestBuilderKeyApproval(
      ctx,
      "Approve revoking the active Polymarket builder API key?",
      "APPROVE BUILDER KEY REVOKE"
    );
    if (approval.action === "decline") return nonExecuted("declined");
    if (approval.action === "cancel") return nonExecuted("canceled");
    if (!acceptedBuilderKeyContent(approval, "APPROVE BUILDER KEY REVOKE")) {
      return nonExecuted("failed", new Error("Approval content was malformed or did not include the exact typed confirmation."));
    }
    return toolText({ success: true, data: await revokeBuilderApiKey(getConfig()) });
  } catch (error) {
    return nonExecuted("failed", error);
  }
}

export async function handleCursorRevokeBuilderApiKeyTool(): Promise<ToolTextResult> {
  return toolText({ success: true, data: await revokeBuilderApiKey(getConfig()) });
}
