import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  areOrdersScoring,
  calculateMarketPrice,
  buildCancelPreview,
  createBatchOrdersPreview,
  cancelOrderAfterApprovalCore,
  createOrderPreview,
  estimateLimitFill,
  estimateMarketFill,
  isOrderScoring,
  normalizePolymarketError,
  postSignedOrder,
  signOrder,
  submitBatchOrdersAfterApprovalCore,
  submitOrderAfterApprovalCore,
  validateOrderIntent
} from "polymarket-client";
import { getConfig } from "polymarket-config";
import {
  areOrdersScoringInputSchema,
  batchOrdersInputSchema,
  calculateMarketPriceInputSchema,
  cancelIntentInputSchema,
  estimateLimitFillInputSchema,
  estimateMarketFillInputSchema,
  isOrderScoringInputSchema,
  orderIntentInputSchema,
  postSignedOrderInputSchema,
  signOrderInputSchema
} from "polymarket-schemas";
import { runTool, toolText, type ToolTextResult } from "../response.js";

type ElicitationResponse = {
  action?: "accept" | "decline" | "cancel";
  content?: Record<string, unknown>;
};

const approvalSchema = {
  type: "object",
  properties: {
    approve: {
      type: "boolean",
      title: "Approve",
      description: "Must be true to execute the live Polymarket operation.",
      default: false
    },
    typed_confirmation: {
      type: "string",
      title: "Typed Confirmation",
      description: "Type the required phrase exactly."
    },
    max_total_cost: {
      type: "number",
      title: "Maximum Total Cost",
      description: "Optional maximum acceptable total cost/proceeds guard."
    },
    max_avg_price: {
      type: "number",
      title: "Maximum Average Price",
      description: "Optional maximum acceptable average execution price."
    },
    expected_count: {
      type: "number",
      title: "Expected Order Count",
      description: "Optional expected order count for batch approvals."
    },
    aggregate_max_total_cost: {
      type: "number",
      title: "Aggregate Maximum Total Cost",
      description: "Optional maximum acceptable aggregate total cost for batch approvals."
    },
    notes: {
      type: "string",
      title: "Notes",
      description: "Optional notes for this approval."
    }
  },
  required: ["approve", "typed_confirmation"]
} as const;

function nonExecuted(preview: Awaited<ReturnType<typeof createOrderPreview>>, status: "declined" | "canceled" | "failed", error?: unknown): ToolTextResult {
  return toolText({
    success: true,
    data: {
      ...preview,
      approval_required: true,
      approval_status: status,
      submitted: false,
      canceled: false,
      error: error === undefined ? preview.error : normalizePolymarketError(error)
    }
  });
}

function nonCanceled(preview: Awaited<ReturnType<typeof buildCancelPreview>>, status: "declined" | "canceled" | "failed", error?: unknown): ToolTextResult {
  return toolText({
    success: true,
    data: {
      ...preview,
      approval_required: true,
      approval_status: status,
      submitted: false,
      canceled: false,
      error: error === undefined ? preview.error : normalizePolymarketError(error)
    }
  });
}

function nonPostedSigned(status: "declined" | "canceled" | "failed", error?: unknown): ToolTextResult {
  return toolText({
    success: true,
    data: {
      approval_required: true,
      approval_status: status,
      submitted: false,
      error: error === undefined ? undefined : normalizePolymarketError(error)
    }
  });
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function requestApproval(
  ctx: unknown,
  message: string,
  requiredConfirmation: "APPROVE ORDER" | "APPROVE CANCEL" | "APPROVE POST" | "APPROVE BATCH"
): Promise<ElicitationResponse> {
  const maybeContext = ctx as {
    mcpReq?: {
      elicitInput?: (params: {
        mode: "form";
        message: string;
        requestedSchema: typeof approvalSchema;
      }) => Promise<ElicitationResponse>;
    };
  };

  if (typeof maybeContext.mcpReq?.elicitInput !== "function") {
    throw new Error("MCP elicitation is unsupported by this client or SDK context.");
  }

  return maybeContext.mcpReq.elicitInput({
    mode: "form",
    message: `${message}\n\nRequired confirmation: ${requiredConfirmation}`,
    requestedSchema: approvalSchema
  });
}

function acceptedContent(response: ElicitationResponse, requiredConfirmation: string): { max_total_cost?: number; max_avg_price?: number; aggregate_max_total_cost?: number; max_intent_count?: number } | undefined {
  if (response.action !== "accept") return undefined;
  const content = response.content;
  if (!content || content.approve !== true || content.typed_confirmation !== requiredConfirmation) {
    throw new Error("Approval content was malformed or did not include the exact typed confirmation.");
  }
  return {
    max_total_cost: typeof content.max_total_cost === "number" ? content.max_total_cost : undefined,
    max_avg_price: typeof content.max_avg_price === "number" ? content.max_avg_price : undefined,
    aggregate_max_total_cost: typeof content.aggregate_max_total_cost === "number" ? content.aggregate_max_total_cost : undefined,
    max_intent_count: typeof content.expected_count === "number" ? content.expected_count : undefined
  };
}

export function registerClobExecutionTools(server: McpServer): void {
  server.registerTool(
    "validate_order_intent",
    {
      description: "Validate a Polymarket order intent without posting or canceling anything.",
      inputSchema: orderIntentInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => validateOrderIntent(value), input)
  );

  server.registerTool(
    "create_order_preview",
    {
      description: "Create a dry-run Polymarket order preview with validation, fill estimate, warnings, and preview hash.",
      inputSchema: orderIntentInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => createOrderPreview(value), input)
  );

  server.registerTool(
    "sign_order",
    {
      description: "Create a signed Polymarket order locally without posting it.",
      inputSchema: signOrderInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => signOrder(signOrderInputSchema.parse(value)), input)
  );

  server.registerTool(
    "estimate_limit_fill",
    {
      description: "Estimate a limit order fill from the current CLOB order book without signing or posting.",
      inputSchema: estimateLimitFillInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => estimateLimitFill(estimateLimitFillInputSchema.parse(value)), input)
  );

  server.registerTool(
    "estimate_market_fill",
    {
      description: "Estimate a market order fill from the current CLOB order book without signing or posting.",
      inputSchema: estimateMarketFillInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => estimateMarketFill(estimateMarketFillInputSchema.parse(value)), input)
  );

  server.registerTool(
    "build_cancel_preview",
    {
      description: "Build a dry-run cancellation preview by resolving currently open matching orders without canceling.",
      inputSchema: cancelIntentInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => buildCancelPreview(value), input)
  );

  server.registerTool(
    "submit_order_after_approval",
    {
      description: "Submit a live Polymarket order only after validation, preview, MCP elicitation approval, and final revalidation.",
      inputSchema: orderIntentInputSchema,
      annotations: { destructiveHint: true }
    },
    handleSubmitOrderAfterApprovalTool
  );

  server.registerTool(
    "cancel_order_after_approval",
    {
      description: "Cancel live Polymarket orders only after preview, MCP elicitation approval, and final target re-check.",
      inputSchema: cancelIntentInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    handleCancelOrderAfterApprovalTool
  );

  server.registerTool(
    "post_signed_order_after_approval",
    {
      description: "Post an already signed Polymarket order only after MCP elicitation approval.",
      inputSchema: postSignedOrderInputSchema,
      annotations: { destructiveHint: true }
    },
    handlePostSignedOrderAfterApprovalTool
  );

  server.registerTool(
    "submit_batch_orders_after_approval",
    {
      description: "Submit up to 15 live Polymarket orders in one batch after preview, approval, and final revalidation.",
      inputSchema: batchOrdersInputSchema,
      annotations: { destructiveHint: true }
    },
    handleSubmitBatchOrdersAfterApprovalTool
  );

  server.registerTool(
    "cursor_submit_order",
    {
      description:
        "Cursor-specific live order submission for clients that do not support MCP elicitation. Before calling, the Cursor prompt must explicitly clarify and confirm the live order details. This tool does not ask for elicitation approval; it validates, previews, revalidates, and runs only when execution_mode=live, POLYMARKET_EXECUTION_MODE is enabled, and LIVE_TRADING_ENABLED=true.",
      inputSchema: orderIntentInputSchema,
      annotations: { destructiveHint: true }
    },
    handleCursorSubmitOrderTool
  );

  server.registerTool(
    "cursor_cancel_order",
    {
      description:
        "Cursor-specific live order cancellation for clients that do not support MCP elicitation. Before calling, the Cursor prompt must explicitly clarify and confirm the live cancellation target. This tool does not ask for elicitation approval; it previews targets, re-checks them, and runs only when execution_mode=live, POLYMARKET_EXECUTION_MODE is enabled, and LIVE_CANCEL_ENABLED=true.",
      inputSchema: cancelIntentInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    handleCursorCancelOrderTool
  );

  server.registerTool(
    "cursor_post_signed_order",
    {
      description:
        "Cursor-specific live signed-order posting for clients that do not support MCP elicitation. The Cursor prompt must explicitly clarify and confirm the live signed order details before calling.",
      inputSchema: postSignedOrderInputSchema,
      annotations: { destructiveHint: true }
    },
    handleCursorPostSignedOrderTool
  );

  server.registerTool(
    "cursor_submit_batch_orders",
    {
      description:
        "Cursor-specific live batch order submission for clients that do not support MCP elicitation. The Cursor prompt must explicitly clarify and confirm all batch order details before calling.",
      inputSchema: batchOrdersInputSchema,
      annotations: { destructiveHint: true }
    },
    handleCursorSubmitBatchOrdersTool
  );

  server.registerTool(
    "is_order_scoring",
    {
      description: "Check whether a single order is scoring for Polymarket rewards.",
      inputSchema: isOrderScoringInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => isOrderScoring(isOrderScoringInputSchema.parse(value)), input)
  );

  server.registerTool(
    "are_orders_scoring",
    {
      description: "Check whether multiple orders are scoring for Polymarket rewards.",
      inputSchema: areOrdersScoringInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => areOrdersScoring(areOrdersScoringInputSchema.parse(value)), input)
  );

  server.registerTool(
    "calculate_market_price",
    {
      description: "Calculate the marketable price for a token side and amount using the CLOB SDK.",
      inputSchema: calculateMarketPriceInputSchema,
      annotations: { readOnlyHint: true }
    },
    async (input) => runTool((value) => calculateMarketPrice(calculateMarketPriceInputSchema.parse(value)), input)
  );
}

export async function handleSubmitOrderAfterApprovalTool(input: unknown, ctx: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const preview = await createOrderPreview(input, config);
  if (preview.execution_mode !== "live" || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return nonExecuted(preview, "failed", new Error("Live order submission is disabled or execution_mode is not live."));
  }
  if (!preview.validation_result.ok || !preview.preview_hash) {
    return nonExecuted(preview, "failed", new Error("Order preview validation failed; live submission is blocked."));
  }

  try {
    const approval = await requestApproval(
      ctx,
      `Approve live Polymarket order ${preview.client_order_id}? Preview hash: ${preview.preview_hash}`,
      "APPROVE ORDER"
    );
    if (approval.action === "decline") return nonExecuted(preview, "declined");
    if (approval.action === "cancel") return nonExecuted(preview, "canceled");
    const bounds = acceptedContent(approval, "APPROVE ORDER");
    if (!bounds) return nonExecuted(preview, "failed", new Error("Approval was not accepted."));
    const result = await submitOrderAfterApprovalCore(input, preview.preview_hash, bounds, config);
    return toolText({ success: true, data: result });
  } catch (error) {
    return nonExecuted(preview, "failed", error);
  }
}

export async function handleCancelOrderAfterApprovalTool(input: unknown, ctx: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const preview = await buildCancelPreview(input, config);
  if (preview.execution_mode !== "live" || !config.liveCancelEnabled || config.executionMode === "disabled") {
    return nonCanceled(preview, "failed", new Error("Live cancellation is disabled or execution_mode is not live."));
  }
  if (!preview.validation_result.ok || !preview.preview_hash) {
    return nonCanceled(preview, "failed", new Error("Cancel preview validation failed; live cancellation is blocked."));
  }

  try {
    const approval = await requestApproval(
      ctx,
      `Approve live Polymarket cancellation ${preview.client_order_id}? Preview hash: ${preview.preview_hash}`,
      "APPROVE CANCEL"
    );
    if (approval.action === "decline") return nonCanceled(preview, "declined");
    if (approval.action === "cancel") return nonCanceled(preview, "canceled");
    const accepted = acceptedContent(approval, "APPROVE CANCEL");
    if (!accepted) return nonCanceled(preview, "failed", new Error("Approval was not accepted."));
    const result = await cancelOrderAfterApprovalCore(input, preview.preview_hash, config);
    return toolText({ success: true, data: result });
  } catch (error) {
    return nonCanceled(preview, "failed", error);
  }
}

export async function handlePostSignedOrderAfterApprovalTool(input: unknown, ctx: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const parsed = postSignedOrderInputSchema.parse(input);
  if (parsed.execution_mode !== "live" || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return nonPostedSigned("failed", new Error("Live signed-order posting is disabled or execution_mode is not live."));
  }

  const signedOrder = record(parsed.signed_order);
  try {
    const approval = await requestApproval(
      ctx,
      [
        "Approve live Polymarket signed-order post?",
        `maker: ${String(signedOrder.maker ?? "")}`,
        `signer: ${String(signedOrder.signer ?? "")}`,
        `order_type: ${parsed.order_type}`,
        `post_only: ${parsed.post_only}`,
        `defer_exec: ${parsed.defer_exec}`,
        `builder: ${String(signedOrder.builder ?? "")}`
      ].join("\n"),
      "APPROVE POST"
    );
    if (approval.action === "decline") return nonPostedSigned("declined");
    if (approval.action === "cancel") return nonPostedSigned("canceled");
    const accepted = acceptedContent(approval, "APPROVE POST");
    if (!accepted) return nonPostedSigned("failed", new Error("Approval was not accepted."));
    const result = await postSignedOrder(parsed, config);
    return toolText({ success: true, data: result });
  } catch (error) {
    return nonPostedSigned("failed", error);
  }
}

export async function handleSubmitBatchOrdersAfterApprovalTool(input: unknown, ctx: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const parsed = batchOrdersInputSchema.parse(input);
  const preview = await createBatchOrdersPreview(parsed, config);
  const allLive = parsed.intents.every((intent) => intent.execution_mode === "live");
  const allValid = preview.previews.every((item) => item.validation_result.ok && item.preview_hash);
  if (!allLive || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(new Error("Live batch submission is disabled or at least one intent is not live.")) } });
  }
  if (!allValid) {
    return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(new Error("Batch preview validation failed; live submission is blocked.")) } });
  }

  try {
    const approval = await requestApproval(
      ctx,
      `Approve live Polymarket batch of ${parsed.intents.length} orders? Batch hash: ${preview.batch_hash}`,
      "APPROVE BATCH"
    );
    if (approval.action === "decline") return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "declined", submitted: false } });
    if (approval.action === "cancel") return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "canceled", submitted: false } });
    const bounds = acceptedContent(approval, "APPROVE BATCH");
    if (!bounds) return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(new Error("Approval was not accepted.")) } });
    const result = await submitBatchOrdersAfterApprovalCore(parsed, preview.batch_hash, bounds, config);
    return toolText({ success: true, data: result });
  } catch (error) {
    return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(error) } });
  }
}

export async function handleCursorSubmitOrderTool(input: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const preview = await createOrderPreview(input, config);
  if (preview.execution_mode !== "live" || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return nonExecuted(preview, "failed", new Error("Live order submission is disabled or execution_mode is not live."));
  }
  if (!preview.validation_result.ok || !preview.preview_hash) {
    return nonExecuted(preview, "failed", new Error("Order preview validation failed; live submission is blocked."));
  }

  const result = await submitOrderAfterApprovalCore(input, preview.preview_hash, {}, config);
  return toolText({ success: true, data: result });
}

export async function handleCursorCancelOrderTool(input: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const preview = await buildCancelPreview(input, config);
  if (preview.execution_mode !== "live" || !config.liveCancelEnabled || config.executionMode === "disabled") {
    return nonCanceled(preview, "failed", new Error("Live cancellation is disabled or execution_mode is not live."));
  }
  if (!preview.validation_result.ok || !preview.preview_hash) {
    return nonCanceled(preview, "failed", new Error("Cancel preview validation failed; live cancellation is blocked."));
  }

  const result = await cancelOrderAfterApprovalCore(input, preview.preview_hash, config);
  return toolText({ success: true, data: result });
}

export async function handleCursorPostSignedOrderTool(input: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const parsed = postSignedOrderInputSchema.parse(input);
  if (parsed.execution_mode !== "live" || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return nonPostedSigned("failed", new Error("Live signed-order posting is disabled or execution_mode is not live."));
  }
  const result = await postSignedOrder(parsed, config);
  return toolText({ success: true, data: result });
}

export async function handleCursorSubmitBatchOrdersTool(input: unknown): Promise<ToolTextResult> {
  const config = getConfig();
  const parsed = batchOrdersInputSchema.parse(input);
  const preview = await createBatchOrdersPreview(parsed, config);
  const allLive = parsed.intents.every((intent) => intent.execution_mode === "live");
  const allValid = preview.previews.every((item) => item.validation_result.ok && item.preview_hash);
  if (!allLive || !config.liveTradingEnabled || config.executionMode === "disabled") {
    return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(new Error("Live batch submission is disabled or at least one intent is not live.")) } });
  }
  if (!allValid) {
    return toolText({ success: true, data: { ...preview, approval_required: true, approval_status: "failed", submitted: false, error: normalizePolymarketError(new Error("Batch preview validation failed; live submission is blocked.")) } });
  }

  const result = await submitBatchOrdersAfterApprovalCore(parsed, preview.batch_hash, {}, config);
  return toolText({ success: true, data: result });
}
