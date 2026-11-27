import { z } from "zod";

// TODO move to common/errors.ts.
export const errorTypeSchema = z.enum([
  "validation_error",
  "unauthenticated",
  "invalid_credentials",
  "geoblocked",
  "api_failure",
  "not_found",
  "auth_error",
  "permission_error",
  "rate_limited",
  "upstream_error",
  "timeout",
  "network_error",
  "unknown_error"
]);

export const errorEnvelopeSchema = z.object({
  type: errorTypeSchema,
  message: z.string(),
  status: z.number().int().optional(),
  retryable: z.boolean(),
  details: z.record(z.string(), z.unknown()).default({}),
  requestId: z.string().optional()
});

// TODO move to common/tool-response.ts.
export const successToolResponseSchema = z.object({
  success: z.literal(true),
  data: z.unknown()
});

export const errorToolResponseSchema = z.object({
  success: z.literal(false),
  error: errorEnvelopeSchema
});

export const toolResponseEnvelopeSchema = z.discriminatedUnion("success", [
  successToolResponseSchema,
  errorToolResponseSchema
]);

// TODO move to common/pagination.ts.
export const paginationInputSchema = z.object({
  limit: z.number().int().min(1).max(100).default(25),
  offset: z.number().int().min(0).optional(),
  cursor: z.string().min(1).optional(),
  after_cursor: z.string().min(1).optional()
});

// TODO move to common/ids.ts and other shared schema helper modules.
const booleanQuerySchema = z.boolean().optional();
const idSchema = z.union([z.string().min(1), z.number().int().nonnegative()]);
const tokenIdSchema = z.string().trim().min(1);
const conditionIdSchema = z.string().trim().min(1);
const clobBatchLimit = 25;
const priceHistoryIntervals = ["max", "1w", "1d", "6h", "1h"] as const;
const orderIdSchema = z.string().trim().min(1);
const cursorSchema = z.string().trim().min(1).optional();
const positiveNumberSchema = z.number().positive().finite();
const approvalStatusSchema = z.enum(["not_required", "requested", "accepted", "declined", "canceled", "failed"]);

export const sideSchema = z.enum(["BUY", "SELL"]);
export const walletAddressSchema = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{40}$/, "Expected an EVM wallet address like 0x followed by 40 hex characters.");
const sortDirectionSchema = z.enum(["asc", "desc", "ASC", "DESC"]).optional();
const dataLimitSchema = z.number().int().min(1).max(100).default(25);
const looseNumericSchema = z.union([z.number(), z.string()]);

// TODO move to gamma/events.ts.
export const listEventsInputSchema = z
  .object({
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).optional(),
    cursor: z.string().min(1).optional(),
    after_cursor: z.string().min(1).optional(),
    active: booleanQuerySchema,
    closed: booleanQuerySchema,
    archived: booleanQuerySchema,
    tag_id: idSchema.optional(),
    tag_slug: z.string().min(1).optional(),
    category: z.string().min(1).optional(),
    slug: z.string().min(1).optional(),
    title_search: z.string().min(1).max(200).optional(),
    order: z.string().min(1).optional(),
    ascending: booleanQuerySchema,
    include_chat: booleanQuerySchema,
    include_template: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/events.ts.
export const eventByIdInputSchema = z
  .object({
    id: idSchema,
    include_chat: booleanQuerySchema,
    include_template: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/events.ts.
export const eventBySlugInputSchema = z
  .object({
    slug: z.string().min(1),
    include_chat: booleanQuerySchema,
    include_template: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/markets.ts.
export const listMarketsInputSchema = z
  .object({
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).optional(),
    cursor: z.string().min(1).optional(),
    after_cursor: z.string().min(1).optional(),
    active: booleanQuerySchema,
    closed: booleanQuerySchema,
    archived: booleanQuerySchema,
    tag_id: idSchema.optional(),
    category: z.string().min(1).optional(),
    slug: z.string().min(1).optional(),
    condition_ids: z.array(z.string().min(1)).optional(),
    clob_token_ids: z.array(z.string().min(1)).optional(),
    order: z.string().min(1).optional(),
    ascending: booleanQuerySchema,
    include_tag: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/markets.ts.
export const marketByIdInputSchema = z
  .object({
    id: idSchema,
    include_tag: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/markets.ts.
export const marketBySlugInputSchema = z
  .object({
    slug: z.string().min(1),
    include_tag: booleanQuerySchema
  })
  .strict();

// TODO move to gamma/markets.ts or clob/markets.ts.
// This belongs with whichever module owns the CLOB token-to-market lookup.
export const marketByTokenInputSchema = z
  .object({
    token_id: tokenIdSchema
  })
  .strict();

// TODO move to common/ids.ts or common/tool-response.ts if kept as generic empty input.
export const emptyInputSchema = z.object({}).strict();

// TODO move to common/ids.ts.
export const tokenIdInputSchema = z
  .object({
    token_id: tokenIdSchema.describe("CLOB outcome token id / asset id. Do not pass Gamma market id here.")
  })
  .strict();

// TODO move to common/ids.ts.
export const conditionIdInputSchema = z
  .object({
    condition_id: conditionIdSchema.describe("CLOB condition id. Do not pass outcome token id here.")
  })
  .strict();

// TODO move to clob/market-data.ts.
export const orderBookRequestSchema = z
  .object({
    token_id: tokenIdSchema.describe("CLOB outcome token id / asset id."),
    side: sideSchema.optional().describe("Accepted for SDK batch compatibility; ignored by the order book endpoint.")
  })
  .strict();

// TODO move to clob/market-data.ts.
export const getOrderBooksInputSchema = z
  .object({
    books: z.array(orderBookRequestSchema).min(1).max(clobBatchLimit)
  })
  .strict();

// TODO move to clob/market-data.ts.
export const priceRequestSchema = z
  .object({
    token_id: tokenIdSchema.describe("CLOB outcome token id / asset id."),
    side: sideSchema
  })
  .strict();

export const getMarketPriceInputSchema = priceRequestSchema;

// TODO move to clob/market-data.ts.
export const batchPriceRequestInputSchema = z
  .object({
    prices: z.array(priceRequestSchema).min(1).max(clobBatchLimit)
  })
  .strict();

// TODO move to clob/market-data.ts.
export const batchTokenInputSchema = z
  .object({
    tokens: z.array(tokenIdInputSchema).min(1).max(clobBatchLimit)
  })
  .strict();

// TODO move to clob/market-data.ts.
export const pricesHistoryInputSchema = z
  .object({
    market: tokenIdSchema.describe("CLOB market parameter used by Polymarket prices-history; for this slice pass the outcome token id."),
    startTs: z.number().int().positive().optional(),
    endTs: z.number().int().positive().optional(),
    fidelity: z.number().int().min(1).max(1440).optional(),
    interval: z.enum(priceHistoryIntervals).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    const hasRange = input.startTs !== undefined || input.endTs !== undefined;
    if (!input.interval && (input.startTs === undefined || input.endTs === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["interval"],
        message: "Provide interval, or provide both startTs and endTs."
      });
    }
    if (hasRange && (input.startTs === undefined || input.endTs === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["startTs"],
        message: "startTs and endTs must be provided together."
      });
    }
    if (input.startTs !== undefined && input.endTs !== undefined && input.startTs >= input.endTs) {
      ctx.addIssue({
        code: "custom",
        path: ["endTs"],
        message: "endTs must be greater than startTs."
      });
    }
  });

// TODO move to clob/auth.ts.
export const validateAuthInputSchema = z.object({}).strict();

// TODO move to clob/auth.ts.
export const deriveApiCredentialsInputSchema = z
  .object({
    nonce: z.number().int().nonnegative().optional()
  })
  .strict();

// TODO move to clob/orders.ts.
export const getUserOrdersInputSchema = z
  .object({
    id: orderIdSchema.optional(),
    market: conditionIdSchema.optional(),
    asset_id: tokenIdSchema.optional(),
    next_cursor: cursorSchema,
    first_page_only: z.boolean().default(true)
  })
  .strict();

// TODO move to clob/orders.ts.
export const getSingleOrderInputSchema = z
  .object({
    order_id: orderIdSchema
  })
  .strict();

// TODO move to clob/trades.ts.
export const getAuthenticatedTradesInputSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    maker_address: walletAddressSchema.optional(),
    market: conditionIdSchema.optional(),
    asset_id: tokenIdSchema.optional(),
    before: z.string().trim().regex(/^\d+$/, "Expected a Unix timestamp string.").optional(),
    after: z.string().trim().regex(/^\d+$/, "Expected a Unix timestamp string.").optional(),
    next_cursor: cursorSchema
  })
  .strict();

// TODO move to clob/account.ts.
export const sendHeartbeatInputSchema = z
  .object({
    heartbeat_id: z.string().trim().optional().default("")
  })
  .strict();

export const balanceAssetTypeSchema = z.enum(["COLLATERAL", "CONDITIONAL"]);

// TODO move to clob/account.ts.
export const balanceAllowanceInputSchema = z
  .object({
    asset_type: balanceAssetTypeSchema.default("COLLATERAL"),
    token_id: tokenIdSchema.optional()
  })
  .strict();

export const orderExecutionModeSchema = z.enum(["dry_run", "live"]);
export const orderKindSchema = z.enum(["LIMIT", "MARKET"]);
export const orderTypeSchema = z.enum(["GTC", "GTD", "FOK", "FAK"]);
export const cancelScopeSchema = z.enum(["single", "multiple", "market", "token", "all"]);

// TODO move to clob/execution.ts.
export const orderIntentSchema = z
  .object({
    strategy_intent_id: z.string().trim().min(1).optional(),
    client_order_id: z.string().trim().min(1).optional(),
    market_id: conditionIdSchema,
    token_id: tokenIdSchema,
    outcome: z.string().trim().min(1).optional(),
    side: sideSchema,
    order_kind: orderKindSchema,
    order_type: orderTypeSchema,
    price: positiveNumberSchema.optional(),
    size: positiveNumberSchema.optional(),
    amount: positiveNumberSchema.optional(),
    max_slippage_bps: z.number().int().min(0).max(10000).optional(),
    expiration: z.number().int().positive().optional(),
    post_only: z.boolean().optional(),
    tick_size: z.enum(["0.1", "0.01", "0.001", "0.0001"]).optional(),
    neg_risk: z.boolean().optional(),
    execution_mode: orderExecutionModeSchema,
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.order_kind === "LIMIT") {
      if (input.size === undefined) {
        ctx.addIssue({ code: "custom", path: ["size"], message: "LIMIT orders require size." });
      }
      if (input.price === undefined) {
        ctx.addIssue({ code: "custom", path: ["price"], message: "LIMIT orders require price." });
      }
      if (input.order_type !== "GTC" && input.order_type !== "GTD") {
        ctx.addIssue({ code: "custom", path: ["order_type"], message: "LIMIT orders only support GTC or GTD." });
      }
    }
    if (input.order_kind === "MARKET") {
      if (input.order_type !== "FOK" && input.order_type !== "FAK") {
        ctx.addIssue({ code: "custom", path: ["order_type"], message: "MARKET orders only support FOK or FAK." });
      }
      if (input.price === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: "MARKET orders require price as a worst-price slippage limit (0 < price < 1)."
        });
      }
      if (input.amount === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["amount"],
          message:
            input.side === "BUY"
              ? "MARKET BUY requires amount (USDC dollars to spend)."
              : "MARKET SELL requires amount (shares to sell)."
        });
      }
      if (input.size !== undefined) {
        ctx.addIssue({ code: "custom", path: ["size"], message: "MARKET orders use amount, not size. Remove size." });
      }
    }
    if (input.order_type === "GTD" && input.expiration === undefined) {
      ctx.addIssue({ code: "custom", path: ["expiration"], message: "GTD orders require expiration." });
    }
    if (input.order_type === "GTD" && input.expiration !== undefined) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (input.expiration <= nowSeconds + 60) {
        ctx.addIssue({
          code: "custom",
          path: ["expiration"],
          message: "GTD expiration must be at least 60 seconds in the future (Polymarket security threshold)."
        });
      }
    }
    if (input.post_only && (input.order_type === "FOK" || input.order_type === "FAK")) {
      ctx.addIssue({ code: "custom", path: ["post_only"], message: "post_only is not supported for FOK/FAK orders." });
    }
    if (input.price !== undefined && (input.price <= 0 || input.price >= 1)) {
      ctx.addIssue({ code: "custom", path: ["price"], message: "Price must satisfy 0 < price < 1." });
    }
  });

// TODO move to clob/execution.ts.
export const cancelIntentSchema = z
  .object({
    strategy_intent_id: z.string().trim().min(1).optional(),
    client_order_id: z.string().trim().min(1).optional(),
    execution_mode: orderExecutionModeSchema,
    cancel_scope: cancelScopeSchema,
    order_id: orderIdSchema.optional(),
    order_ids: z.array(orderIdSchema).min(1).max(3000).optional(),
    market_id: conditionIdSchema.optional(),
    token_id: tokenIdSchema.optional(),
    reason: z.string().trim().min(1).max(500).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.cancel_scope === "single" && input.order_id === undefined) {
      ctx.addIssue({ code: "custom", path: ["order_id"], message: "single cancel requires order_id." });
    }
    if (input.cancel_scope === "multiple" && input.order_ids === undefined) {
      ctx.addIssue({ code: "custom", path: ["order_ids"], message: "multiple cancel requires order_ids." });
    }
    if (input.cancel_scope === "market" && input.market_id === undefined) {
      ctx.addIssue({ code: "custom", path: ["market_id"], message: "market cancel requires market_id." });
    }
    if (input.cancel_scope === "token" && input.token_id === undefined) {
      ctx.addIssue({ code: "custom", path: ["token_id"], message: "token cancel requires token_id." });
    }
  });

export const signableOrderIntentSchema = z
  .object({
    strategy_intent_id: z.string().trim().min(1).optional(),
    client_order_id: z.string().trim().min(1).optional(),
    market_id: conditionIdSchema,
    token_id: tokenIdSchema,
    outcome: z.string().trim().min(1).optional(),
    side: sideSchema,
    order_kind: orderKindSchema,
    order_type: orderTypeSchema,
    price: positiveNumberSchema.optional(),
    size: positiveNumberSchema.optional(),
    amount: positiveNumberSchema.optional(),
    max_slippage_bps: z.number().int().min(0).max(10000).optional(),
    expiration: z.number().int().positive().optional(),
    post_only: z.boolean().optional(),
    tick_size: z.enum(["0.1", "0.01", "0.001", "0.0001"]).optional(),
    neg_risk: z.boolean().optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.order_kind === "LIMIT") {
      if (input.size === undefined) {
        ctx.addIssue({ code: "custom", path: ["size"], message: "LIMIT orders require size." });
      }
      if (input.price === undefined) {
        ctx.addIssue({ code: "custom", path: ["price"], message: "LIMIT orders require price." });
      }
      if (input.order_type !== "GTC" && input.order_type !== "GTD") {
        ctx.addIssue({ code: "custom", path: ["order_type"], message: "LIMIT orders only support GTC or GTD." });
      }
    }
    if (input.order_kind === "MARKET") {
      if (input.order_type !== "FOK" && input.order_type !== "FAK") {
        ctx.addIssue({ code: "custom", path: ["order_type"], message: "MARKET orders only support FOK or FAK." });
      }
      if (input.price === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: "MARKET orders require price as a worst-price slippage limit (0 < price < 1)."
        });
      }
      if (input.amount === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["amount"],
          message:
            input.side === "BUY"
              ? "MARKET BUY requires amount (USDC dollars to spend)."
              : "MARKET SELL requires amount (shares to sell)."
        });
      }
      if (input.size !== undefined) {
        ctx.addIssue({ code: "custom", path: ["size"], message: "MARKET orders use amount, not size. Remove size." });
      }
    }
    if (input.order_type === "GTD" && input.expiration === undefined) {
      ctx.addIssue({ code: "custom", path: ["expiration"], message: "GTD orders require expiration." });
    }
    if (input.order_type === "GTD" && input.expiration !== undefined) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (input.expiration <= nowSeconds + 60) {
        ctx.addIssue({
          code: "custom",
          path: ["expiration"],
          message: "GTD expiration must be at least 60 seconds in the future (Polymarket security threshold)."
        });
      }
    }
    if (input.post_only && (input.order_type === "FOK" || input.order_type === "FAK")) {
      ctx.addIssue({ code: "custom", path: ["post_only"], message: "post_only is not supported for FOK/FAK orders." });
    }
    if (input.price !== undefined && (input.price <= 0 || input.price >= 1)) {
      ctx.addIssue({ code: "custom", path: ["price"], message: "Price must satisfy 0 < price < 1." });
    }
  });

export const orderIntentInputSchema = z.object({ intent: orderIntentSchema }).strict();
export const cancelIntentInputSchema = z.object({ intent: cancelIntentSchema }).strict();
export const signedOrderShapeSchema = z.object({}).passthrough();
export const signOrderInputSchema = z
  .object({
    intent: signableOrderIntentSchema
  })
  .strict();
export const postSignedOrderInputSchema = z
  .object({
    signed_order: signedOrderShapeSchema,
    order_type: orderTypeSchema,
    post_only: z.boolean().default(false),
    defer_exec: z.boolean().default(false),
    execution_mode: orderExecutionModeSchema,
    client_order_id: z.string().trim().min(1).optional(),
    strategy_intent_id: z.string().trim().min(1).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.post_only && (input.order_type === "FOK" || input.order_type === "FAK")) {
      ctx.addIssue({ code: "custom", path: ["post_only"], message: "post_only is not supported for FOK/FAK orders." });
    }
  });
export const batchOrdersInputSchema = z
  .object({
    intents: z.array(orderIntentSchema).min(1).max(15),
    post_only: z.boolean().default(false),
    defer_exec: z.boolean().default(false)
  })
  .strict();
export const isOrderScoringInputSchema = z
  .object({
    order_id: orderIdSchema
  })
  .strict();
export const areOrdersScoringInputSchema = z
  .object({
    order_ids: z.array(orderIdSchema).min(1).max(3000)
  })
  .strict();
export const calculateMarketPriceInputSchema = z
  .object({
    token_id: tokenIdSchema,
    side: sideSchema,
    amount: positiveNumberSchema,
    order_type: z.enum(["FOK", "FAK"]).optional()
  })
  .strict();
export const estimateLimitFillInputSchema = z
  .object({
    token_id: tokenIdSchema,
    side: sideSchema,
    price: positiveNumberSchema,
    size: positiveNumberSchema
  })
  .strict();
export const estimateMarketFillInputSchema = z
  .object({
    token_id: tokenIdSchema,
    side: sideSchema,
    price: positiveNumberSchema.optional(),
    amount: positiveNumberSchema.optional(),
    size: positiveNumberSchema.optional(),
    order_type: z.enum(["FOK", "FAK"]).default("FOK")
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.amount === undefined && input.size === undefined) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Provide amount or size." });
    }
  });

export const validationIssueSchema = z.object({
  field: z.string().optional(),
  message: z.string(),
  severity: z.enum(["error", "warning"]).default("error")
});

export const validationResultSchema = z
  .object({
    ok: z.boolean(),
    errors: z.array(validationIssueSchema).default([]),
    warnings: z.array(validationIssueSchema).default([])
  })
  .passthrough();

export const estimatedFillSchema = z
  .object({
    immediate_fill_size: z.number().default(0),
    average_execution_price: z.number().optional(),
    worst_execution_price: z.number().optional(),
    total_cost: z.number().default(0),
    unfilled_size: z.number().default(0),
    unfilled_amount: z.number().default(0),
    price_impact_bps: z.number().optional(),
    rests_on_book: z.boolean().default(false),
    crosses_spread: z.boolean().default(false),
    book_hash: z.string().optional()
  })
  .passthrough();

export const executionToolResultSchema = z
  .object({
    approval_required: z.boolean(),
    approval_status: approvalStatusSchema,
    execution_mode: orderExecutionModeSchema,
    live_submission_enabled: z.boolean(),
    client_order_id: z.string(),
    strategy_intent_id: z.string().optional(),
    validation_result: validationResultSchema,
    estimated_fill: estimatedFillSchema.optional(),
    warnings: z.array(z.string()).default([]),
    preview_hash: z.string().optional(),
    submitted: z.boolean(),
    canceled: z.boolean(),
    polymarket_response: z.unknown().optional(),
    error: z.unknown().optional()
  })
  .passthrough();

export const signedOrderResultSchema = z
  .object({
    signed_order: signedOrderShapeSchema,
    owner: z.string(),
    order_kind: orderKindSchema,
    order_type: orderTypeSchema,
    tick_size: z.enum(["0.1", "0.01", "0.001", "0.0001"]).optional(),
    neg_risk: z.boolean().optional(),
    builder_code: z.string().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const postOrderResponseSchema = z
  .object({
    success: z.boolean(),
    errorMsg: z.string().optional(),
    orderID: z.string().optional(),
    status: z.enum(["live", "matched", "delayed", "unmatched"]).optional(),
    takingAmount: z.string().optional(),
    makingAmount: z.string().optional(),
    transactionsHashes: z.array(z.string()).default([]),
    observed_at: z.string(),
    error: errorEnvelopeSchema.optional()
  })
  .passthrough();

export const batchSubmissionResultSchema = z
  .object({
    batch_hash: z.string(),
    intents: z.array(
      z
        .object({
          preview: executionToolResultSchema,
          response: postOrderResponseSchema.optional(),
          error: errorEnvelopeSchema.optional()
        })
        .passthrough()
    ),
    aggregate: z.object({
      submitted_count: z.number().int().nonnegative(),
      failed_count: z.number().int().nonnegative()
    }),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to gamma/search.ts.
export const searchPolymarketInputSchema = z
  .object({
    q: z.string().trim().min(1).max(200),
    limit: z.number().int().min(1).max(100).default(25),
    limit_per_type: z.number().int().min(1).max(25).default(5),
    page: z.number().int().min(1).default(1),
    active: booleanQuerySchema,
    closed: booleanQuerySchema,
    archived: booleanQuerySchema,
    cache: booleanQuerySchema,
    events_status: z.string().min(1).optional(),
    events_tag: z.string().min(1).optional(),
    tag: z.string().min(1).optional(),
    category: z.string().min(1).optional(),
    keep_closed_markets: booleanQuerySchema,
    sort: z.string().min(1).optional(),
    ascending: booleanQuerySchema,
    search_tags: booleanQuerySchema,
    search_profiles: booleanQuerySchema,
    recurrence: z.string().min(1).optional(),
    exclude_tag_id: idSchema.optional(),
    optimized: booleanQuerySchema
  })
  .strict();

// TODO move to data/profile.ts.
export const publicProfileInputSchema = z
  .object({
    address: walletAddressSchema
  })
  .strict();

// TODO move to data/positions.ts.
export const currentPositionsInputSchema = z
  .object({
    user: walletAddressSchema,
    market: z.string().trim().min(1).optional(),
    eventId: idSchema.optional(),
    sizeThreshold: looseNumericSchema.optional(),
    redeemable: booleanQuerySchema,
    mergeable: booleanQuerySchema,
    limit: dataLimitSchema,
    offset: z.number().int().min(0).optional(),
    sortBy: z.string().trim().min(1).max(100).optional(),
    sortDirection: sortDirectionSchema,
    title: z.string().trim().min(1).max(200).optional()
  })
  .strict();

// TODO move to data/positions.ts.
export const closedPositionsInputSchema = z
  .object({
    user: walletAddressSchema,
    market: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    eventId: idSchema.optional(),
    limit: dataLimitSchema,
    offset: z.number().int().min(0).optional(),
    sortBy: z.string().trim().min(1).max(100).optional(),
    sortDirection: sortDirectionSchema
  })
  .strict();

// TODO move to data/activity.ts.
export const userActivityInputSchema = z
  .object({
    limit: dataLimitSchema,
    offset: z.number().int().min(0).optional(),
    user: walletAddressSchema,
    market: z.string().trim().min(1).optional(),
    eventId: idSchema.optional(),
    type: z.string().trim().min(1).max(50).optional(),
    start: looseNumericSchema.optional(),
    end: looseNumericSchema.optional(),
    sortBy: z.string().trim().min(1).max(100).optional(),
    sortDirection: sortDirectionSchema,
    side: sideSchema.optional()
  })
  .strict();

// TODO move to data/positions.ts.
export const totalPositionValueInputSchema = z
  .object({
    user: walletAddressSchema,
    market: z.string().trim().min(1).optional()
  })
  .strict();

// TODO move to data/trades.ts.
export const tradesForUserOrMarketsInputSchema = z
  .object({
    limit: dataLimitSchema,
    offset: z.number().int().min(0).optional(),
    takerOnly: booleanQuerySchema,
    filterType: z.string().trim().min(1).max(50).optional(),
    filterAmount: looseNumericSchema.optional(),
    market: z.string().trim().min(1).optional(),
    eventId: idSchema.optional(),
    user: walletAddressSchema.optional(),
    side: sideSchema.optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (!input.user && !input.market && input.eventId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["user"],
        message: "Provide at least one of user, market, or eventId."
      });
    }
  });

// TODO move to data/trades.ts.
export const totalMarketsTradedInputSchema = z
  .object({
    user: walletAddressSchema
  })
  .strict();

// TODO move to gamma/tags.ts, or common/tag.ts if reused across surfaces.
const tagSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    label: z.string().optional(),
    name: z.string().optional(),
    slug: z.string().optional()
  })
  .passthrough();

// TODO move to gamma/markets.ts.
export const marketSchema = z
  .object({
    id: z.string().optional(),
    slug: z.string().optional(),
    question: z.string().optional(),
    title: z.string().optional(),
    active: z.boolean().optional(),
    closed: z.boolean().optional(),
    archived: z.boolean().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    resolutionDate: z.string().optional(),
    eventId: z.string().optional(),
    eventSlug: z.string().optional(),
    conditionId: z.string().optional(),
    tokenIds: z.array(z.string()).default([]),
    outcomes: z.array(z.unknown()).default([]),
    volume: z.union([z.number(), z.string()]).optional(),
    liquidity: z.union([z.number(), z.string()]).optional(),
    tags: z.array(tagSchema).default([]),
    category: z.string().optional()
  })
  .passthrough();

// TODO move to gamma/events.ts.
export const eventSchema = z
  .object({
    id: z.string().optional(),
    slug: z.string().optional(),
    title: z.string().optional(),
    question: z.string().optional(),
    active: z.boolean().optional(),
    closed: z.boolean().optional(),
    archived: z.boolean().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    resolutionDate: z.string().optional(),
    marketIds: z.array(z.string()).default([]),
    conditionIds: z.array(z.string()).default([]),
    tokenIds: z.array(z.string()).default([]),
    volume: z.union([z.number(), z.string()]).optional(),
    liquidity: z.union([z.number(), z.string()]).optional(),
    tags: z.array(tagSchema).default([]),
    category: z.string().optional(),
    markets: z.array(marketSchema).default([])
  })
  .passthrough();

// TODO move to gamma/search.ts.
export const searchResultSchema = z
  .object({
    query: z.string(),
    events: z.array(eventSchema).default([]),
    markets: z.array(marketSchema).default([]),
    tags: z.array(tagSchema).default([]),
    profiles: z.array(z.unknown()).default([]),
    rawResultKeys: z.array(z.string()).default([])
  })
  .passthrough();

// TODO move to data/profile.ts.
export const publicProfileSchema = z
  .object({
    address: z.string().optional(),
    proxyWallet: z.string().optional(),
    username: z.string().optional(),
    name: z.string().optional(),
    pseudonym: z.string().optional(),
    bio: z.string().optional(),
    image: z.string().optional(),
    avatar: z.string().optional(),
    createdAt: z.string().optional()
  })
  .passthrough();

// TODO move to data/positions.ts.
export const userPositionSchema = z
  .object({
    user: z.string().optional(),
    market: z.string().optional(),
    eventId: z.string().optional(),
    conditionId: z.string().optional(),
    tokenId: z.string().optional(),
    title: z.string().optional(),
    outcome: z.string().optional(),
    size: looseNumericSchema.optional(),
    value: looseNumericSchema.optional(),
    initialValue: looseNumericSchema.optional(),
    currentValue: looseNumericSchema.optional(),
    cashPnl: looseNumericSchema.optional(),
    percentPnl: looseNumericSchema.optional(),
    avgPrice: looseNumericSchema.optional(),
    currentPrice: looseNumericSchema.optional(),
    redeemable: z.boolean().optional(),
    mergeable: z.boolean().optional()
  })
  .passthrough();

// TODO move to data/activity.ts.
export const userActivitySchema = z
  .object({
    user: z.string().optional(),
    market: z.string().optional(),
    eventId: z.string().optional(),
    conditionId: z.string().optional(),
    tokenId: z.string().optional(),
    title: z.string().optional(),
    outcome: z.string().optional(),
    type: z.string().optional(),
    side: z.string().optional(),
    size: looseNumericSchema.optional(),
    price: looseNumericSchema.optional(),
    value: looseNumericSchema.optional(),
    timestamp: looseNumericSchema.optional(),
    createdAt: z.string().optional(),
    transactionHash: z.string().optional()
  })
  .passthrough();

// TODO move to data/positions.ts.
export const totalPositionValueSchema = z
  .object({
    user: z.string().optional(),
    market: z.string().optional(),
    value: looseNumericSchema.optional(),
    totalValue: looseNumericSchema.optional()
  })
  .passthrough();

// TODO move to data/trades.ts.
export const publicTradeSchema = z
  .object({
    id: z.string().optional(),
    user: z.string().optional(),
    market: z.string().optional(),
    eventId: z.string().optional(),
    conditionId: z.string().optional(),
    tokenId: z.string().optional(),
    outcome: z.string().optional(),
    side: z.string().optional(),
    size: looseNumericSchema.optional(),
    price: looseNumericSchema.optional(),
    value: looseNumericSchema.optional(),
    timestamp: looseNumericSchema.optional(),
    transactionHash: z.string().optional()
  })
  .passthrough();

// TODO move to data/trades.ts.
export const totalMarketsTradedSchema = z
  .object({
    user: z.string().optional(),
    count: z.number().int().nonnegative().optional(),
    totalMarketsTraded: z.number().int().nonnegative().optional()
  })
  .passthrough();

// TODO move to clob/market-data.ts.
const priceLevelSchema = z.object({
  price: z.string(),
  size: z.string()
});

// TODO move to clob/market-data.ts.
export const normalizedOrderBookSchema = z
  .object({
    market_id: z.string().optional(),
    condition_id: z.string().optional(),
    token_id: z.string(),
    bids: z.array(priceLevelSchema).default([]),
    asks: z.array(priceLevelSchema).default([]),
    best_bid: z.string().optional(),
    best_ask: z.string().optional(),
    spread: z.string().optional(),
    observed_at: z.string(),
    timestamp: z.string().optional(),
    hash: z.string().optional(),
    last_trade_price: z.string().optional(),
    min_order_size: z.string().optional(),
    tick_size: z.string().optional(),
    neg_risk: z.boolean().optional()
  })
  .passthrough();

// TODO move to clob/market-data.ts.
export const normalizedPriceSchema = z
  .object({
    token_id: z.string(),
    market_id: z.string().optional(),
    condition_id: z.string().optional(),
    side: sideSchema.optional(),
    price: z.union([z.string(), z.number()]).optional(),
    midpoint: z.union([z.string(), z.number()]).optional(),
    spread: z.union([z.string(), z.number()]).optional(),
    bid: z.union([z.string(), z.number()]).optional(),
    ask: z.union([z.string(), z.number()]).optional(),
    timestamp: z.union([z.string(), z.number()]).optional(),
    observed_at: z.string(),
    raw: z.unknown().optional()
  })
  .passthrough();

// TODO move to clob/market-data.ts.
export const priceHistoryPointSchema = z
  .object({
    token_id: z.string().optional(),
    market_id: z.string().optional(),
    condition_id: z.string().optional(),
    price: z.number(),
    timestamp: z.number(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/market-data.ts.
export const feeRateSchema = z
  .object({
    token_id: z.string(),
    base_fee: z.number(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/market-data.ts.
export const tickSizeSchema = z
  .object({
    token_id: z.string(),
    minimum_tick_size: z.string(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/market-data.ts or clob/markets.ts.
export const clobMarketInfoSchema = z
  .object({
    condition_id: z.string(),
    tokens: z.array(
      z.object({
        token_id: z.string(),
        outcome: z.string().optional()
      })
    ),
    minimum_tick_size: z.union([z.string(), z.number()]).optional(),
    neg_risk: z.boolean().optional(),
    fee_rate: z.number().optional(),
    fee_exponent: z.number().optional(),
    maker_base_fee: z.number().optional(),
    taker_base_fee: z.number().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const clobAuthStateSchema = z.enum([
  "ok",
  "unauthenticated",
  "invalid_credentials",
  "geoblocked",
  "rate_limited",
  "api_failure"
]);

// TODO move to clob/auth.ts.
export const clobAuthStatusSchema = z
  .object({
    ok: z.boolean(),
    status: clobAuthStateSchema,
    skipped: z.boolean().optional(),
    message: z.string().optional(),
    credential_source: z.enum(["env", "derived", "missing"]).optional(),
    has_private_key: z.boolean().optional(),
    has_api_credentials: z.boolean().optional(),
    has_builder_code: z.boolean().optional(),
    builder_code_fingerprint: z.string().optional(),
    signature_type: z.number().int().min(0).max(3).optional(),
    closed_only: z.boolean().optional(),
    geoblock: z
      .object({
        blocked: z.boolean(),
        country: z.string().optional(),
        region: z.string().optional()
      })
      .optional(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/auth.ts.
export const derivedApiCredentialsStatusSchema = z
  .object({
    derived: z.boolean(),
    credential_source: z.literal("derived"),
    key_fingerprint: z.string().optional(),
    has_secret: z.boolean(),
    has_passphrase: z.boolean(),
    env_vars: z.array(z.string()),
    message: z.string(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/orders.ts.
export const clobOrderSchema = z
  .object({
    id: z.string().optional(),
    status: z.string().optional(),
    owner: z.string().optional(),
    maker_address: z.string().optional(),
    market: z.string().optional(),
    asset_id: z.string().optional(),
    side: z.string().optional(),
    original_size: z.string().optional(),
    size_matched: z.string().optional(),
    price: z.string().optional(),
    associate_trades: z.array(z.string()).default([]),
    outcome: z.string().optional(),
    created_at: z.number().optional(),
    expiration: z.string().optional(),
    order_type: z.string().optional(),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to clob/trades.ts.
export const clobTradeSchema = z
  .object({
    id: z.string().optional(),
    taker_order_id: z.string().optional(),
    market: z.string().optional(),
    asset_id: z.string().optional(),
    side: z.string().optional(),
    size: z.string().optional(),
    fee_rate_bps: z.string().optional(),
    price: z.string().optional(),
    status: z.string().optional(),
    match_time: z.string().optional(),
    last_update: z.string().optional(),
    outcome: z.string().optional(),
    bucket_index: z.number().optional(),
    owner: z.string().optional(),
    maker_address: z.string().optional(),
    maker_orders: z.array(z.unknown()).default([]),
    transaction_hash: z.string().optional(),
    trader_side: z.string().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const clobTradesPageSchema = z
  .object({
    trades: z.array(clobTradeSchema).default([]),
    next_cursor: z.string().optional(),
    limit: z.number().optional(),
    count: z.number().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const getBuilderTradesInputSchema = z
  .object({
    market: conditionIdSchema.optional(),
    asset_id: tokenIdSchema.optional(),
    before: z.string().optional(),
    after: z.string().optional(),
    next_cursor: cursorSchema
  })
  .strict();

export const builderTradeSchema = z
  .object({
    id: z.string(),
    tradeType: z.string(),
    takerOrderHash: z.string(),
    builder: z.string(),
    market: z.string(),
    assetId: z.string(),
    side: z.string(),
    size: z.string(),
    sizeUsdc: z.string(),
    price: z.string(),
    status: z.string(),
    outcome: z.string(),
    outcomeIndex: z.number().int(),
    owner: z.string(),
    maker: z.string(),
    transactionHash: z.string(),
    matchTime: z.string(),
    bucketIndex: z.number().int(),
    fee: z.string(),
    feeUsdc: z.string(),
    err_msg: z.string().nullable().optional(),
    createdAt: z.string().nullable(),
    updatedAt: z.string().nullable()
  })
  .passthrough();

export const builderTradesPageSchema = z
  .object({
    trades: z.array(builderTradeSchema).default([]),
    next_cursor: z.string().optional(),
    limit: z.number().optional(),
    count: z.number().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const builderFeeRatesSchema = z.record(
  z.string(),
  z.object({ maker: z.number(), taker: z.number() })
);

export const builderStatusSchema = z.object({
  has_builder_code: z.boolean(),
  builder_code_fingerprint: z.string().optional(),
  has_builder_api_credentials: z.boolean(),
  signature_type: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  funder_address_present: z.boolean(),
  observed_at: z.string()
});

export const builderApiKeyCreateResultSchema = z.object({
  key_fingerprint: z.string(),
  observed_at: z.string()
});

export const builderApiKeysResultSchema = z.object({
  keys: z.array(
    z.object({
      key_fingerprint: z.string(),
      createdAt: z.string().optional(),
      revokedAt: z.string().optional()
    })
  ),
  observed_at: z.string()
});

export const builderApiKeyRevokeResultSchema = z.object({
  revoked: z.literal(true),
  observed_at: z.string()
});

export const heartbeatResponseSchema = z
  .object({
    heartbeat_id: z.string().optional(),
    error_msg: z.string().optional(),
    observed_at: z.string()
  })
  .passthrough();

export const balanceAllowanceSchema = z
  .object({
    asset_type: balanceAssetTypeSchema,
    token_id: z.string().optional(),
    balance: z.string().optional(),
    allowance: z.string().optional(),
    allowances: z.record(z.string(), z.string()).default({}),
    observed_at: z.string()
  })
  .passthrough();

// TODO move to health.ts.
export const healthReportSchema = z.object({
  gamma: z.object({
    ok: z.boolean(),
    checks: z.array(
      z.object({
        name: z.string(),
        ok: z.boolean(),
        message: z.string().optional()
      })
    ).default([]),
    errors: z.array(errorEnvelopeSchema).default([])
  }),
  clobPublic: z.object({
    ok: z.boolean(),
    skipped: z.boolean().optional(),
    message: z.string().optional(),
    sample: z.record(z.string(), z.unknown()).optional(),
    checks: z.array(
      z.object({
        name: z.string(),
        ok: z.boolean(),
        message: z.string().optional()
      })
    ).default([]).optional(),
    errors: z.array(errorEnvelopeSchema).default([]).optional()
  }),
  data: z.object({
    ok: z.boolean(),
    skipped: z.boolean().optional(),
    message: z.string().optional(),
    sample: z.record(z.string(), z.unknown()).optional(),
    checks: z.array(
      z.object({
        name: z.string(),
        ok: z.boolean(),
        message: z.string().optional()
      })
    ).default([]).optional(),
    errors: z.array(errorEnvelopeSchema).default([]).optional()
  }),
  clobAuth: clobAuthStatusSchema,
  executionMode: z.enum(["disabled", "manual", "supervised", "autonomous"]),
  errors: z.array(z.string())
});

// TODO keep index.ts as the barrel for these exported types after schemas move.
export type ErrorType = z.infer<typeof errorTypeSchema>;
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
export type ToolResponseEnvelope = z.infer<typeof toolResponseEnvelopeSchema>;
export type PaginationInput = z.infer<typeof paginationInputSchema>;
export type ListEventsInput = z.input<typeof listEventsInputSchema>;
export type ParsedListEventsInput = z.infer<typeof listEventsInputSchema>;
export type EventByIdInput = z.input<typeof eventByIdInputSchema>;
export type EventBySlugInput = z.input<typeof eventBySlugInputSchema>;
export type ListMarketsInput = z.input<typeof listMarketsInputSchema>;
export type ParsedListMarketsInput = z.infer<typeof listMarketsInputSchema>;
export type MarketByIdInput = z.input<typeof marketByIdInputSchema>;
export type MarketBySlugInput = z.input<typeof marketBySlugInputSchema>;
export type MarketByTokenInput = z.input<typeof marketByTokenInputSchema>;
export type SearchPolymarketInput = z.input<typeof searchPolymarketInputSchema>;
export type ParsedSearchPolymarketInput = z.infer<typeof searchPolymarketInputSchema>;
export type PublicProfileInput = z.input<typeof publicProfileInputSchema>;
export type CurrentPositionsInput = z.input<typeof currentPositionsInputSchema>;
export type ClosedPositionsInput = z.input<typeof closedPositionsInputSchema>;
export type UserActivityInput = z.input<typeof userActivityInputSchema>;
export type TotalPositionValueInput = z.input<typeof totalPositionValueInputSchema>;
export type TradesForUserOrMarketsInput = z.input<typeof tradesForUserOrMarketsInputSchema>;
export type TotalMarketsTradedInput = z.input<typeof totalMarketsTradedInputSchema>;
export type TokenIdInput = z.input<typeof tokenIdInputSchema>;
export type ConditionIdInput = z.input<typeof conditionIdInputSchema>;
export type GetOrderBooksInput = z.input<typeof getOrderBooksInputSchema>;
export type ParsedGetOrderBooksInput = z.infer<typeof getOrderBooksInputSchema>;
export type GetMarketPriceInput = z.input<typeof getMarketPriceInputSchema>;
export type BatchPriceRequestInput = z.input<typeof batchPriceRequestInputSchema>;
export type ParsedBatchPriceRequestInput = z.infer<typeof batchPriceRequestInputSchema>;
export type BatchTokenInput = z.input<typeof batchTokenInputSchema>;
export type ParsedBatchTokenInput = z.infer<typeof batchTokenInputSchema>;
export type PricesHistoryInput = z.input<typeof pricesHistoryInputSchema>;
export type ParsedPricesHistoryInput = z.infer<typeof pricesHistoryInputSchema>;
export type ValidateAuthInput = z.input<typeof validateAuthInputSchema>;
export type DeriveApiCredentialsInput = z.input<typeof deriveApiCredentialsInputSchema>;
export type GetUserOrdersInput = z.input<typeof getUserOrdersInputSchema>;
export type ParsedGetUserOrdersInput = z.infer<typeof getUserOrdersInputSchema>;
export type GetSingleOrderInput = z.input<typeof getSingleOrderInputSchema>;
export type GetAuthenticatedTradesInput = z.input<typeof getAuthenticatedTradesInputSchema>;
export type SendHeartbeatInput = z.input<typeof sendHeartbeatInputSchema>;
export type ParsedSendHeartbeatInput = z.infer<typeof sendHeartbeatInputSchema>;
export type BalanceAllowanceInput = z.input<typeof balanceAllowanceInputSchema>;
export type ParsedBalanceAllowanceInput = z.infer<typeof balanceAllowanceInputSchema>;
export type OrderIntent = z.input<typeof orderIntentSchema>;
export type ParsedOrderIntent = z.infer<typeof orderIntentSchema>;
export type CancelIntent = z.input<typeof cancelIntentSchema>;
export type ParsedCancelIntent = z.infer<typeof cancelIntentSchema>;
export type OrderIntentInput = z.input<typeof orderIntentInputSchema>;
export type CancelIntentInput = z.input<typeof cancelIntentInputSchema>;
export type SignedOrderShape = z.infer<typeof signedOrderShapeSchema>;
export type SignOrderInput = z.input<typeof signOrderInputSchema>;
export type ParsedSignOrderInput = z.infer<typeof signOrderInputSchema>;
export type PostSignedOrderInput = z.input<typeof postSignedOrderInputSchema>;
export type ParsedPostSignedOrderInput = z.infer<typeof postSignedOrderInputSchema>;
export type BatchOrdersInput = z.input<typeof batchOrdersInputSchema>;
export type ParsedBatchOrdersInput = z.infer<typeof batchOrdersInputSchema>;
export type IsOrderScoringInput = z.input<typeof isOrderScoringInputSchema>;
export type AreOrdersScoringInput = z.input<typeof areOrdersScoringInputSchema>;
export type CalculateMarketPriceInput = z.input<typeof calculateMarketPriceInputSchema>;
export type EstimateLimitFillInput = z.input<typeof estimateLimitFillInputSchema>;
export type EstimateMarketFillInput = z.input<typeof estimateMarketFillInputSchema>;
export type ValidationIssue = z.infer<typeof validationIssueSchema>;
export type ValidationResult = z.infer<typeof validationResultSchema>;
export type EstimatedFill = z.infer<typeof estimatedFillSchema>;
export type ExecutionToolResult = z.infer<typeof executionToolResultSchema>;
export type SignedOrderResult = z.infer<typeof signedOrderResultSchema>;
export type PostOrderResponse = z.infer<typeof postOrderResponseSchema>;
export type BatchSubmissionResult = z.infer<typeof batchSubmissionResultSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Market = z.infer<typeof marketSchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type UserPosition = z.infer<typeof userPositionSchema>;
export type UserActivity = z.infer<typeof userActivitySchema>;
export type TotalPositionValue = z.infer<typeof totalPositionValueSchema>;
export type PublicTrade = z.infer<typeof publicTradeSchema>;
export type TotalMarketsTraded = z.infer<typeof totalMarketsTradedSchema>;
export type NormalizedOrderBook = z.infer<typeof normalizedOrderBookSchema>;
export type NormalizedPrice = z.infer<typeof normalizedPriceSchema>;
export type PriceHistoryPoint = z.infer<typeof priceHistoryPointSchema>;
export type FeeRate = z.infer<typeof feeRateSchema>;
export type TickSize = z.infer<typeof tickSizeSchema>;
export type ClobMarketInfo = z.infer<typeof clobMarketInfoSchema>;
export type ClobAuthStatus = z.infer<typeof clobAuthStatusSchema>;
export type DerivedApiCredentialsStatus = z.infer<typeof derivedApiCredentialsStatusSchema>;
export type ClobOrder = z.infer<typeof clobOrderSchema>;
export type ClobTrade = z.infer<typeof clobTradeSchema>;
export type ClobTradesPage = z.infer<typeof clobTradesPageSchema>;
export type GetBuilderTradesInput = z.input<typeof getBuilderTradesInputSchema>;
export type ParsedGetBuilderTradesInput = z.infer<typeof getBuilderTradesInputSchema>;
export type BuilderTrade = z.infer<typeof builderTradeSchema>;
export type BuilderTradesPage = z.infer<typeof builderTradesPageSchema>;
export type BuilderFeeRates = z.infer<typeof builderFeeRatesSchema>;
export type BuilderStatus = z.infer<typeof builderStatusSchema>;
export type BuilderApiKeyCreateResult = z.infer<typeof builderApiKeyCreateResultSchema>;
export type BuilderApiKeysResult = z.infer<typeof builderApiKeysResultSchema>;
export type BuilderApiKeyRevokeResult = z.infer<typeof builderApiKeyRevokeResultSchema>;
export type HeartbeatResponse = z.infer<typeof heartbeatResponseSchema>;
export type BalanceAllowance = z.infer<typeof balanceAllowanceSchema>;
export type HealthReport = z.infer<typeof healthReportSchema>;
