import { AssetType, OrderType, Side, type OrderMarketCancelParams } from "@polymarket/clob-client-v2-canary";
import { createHash } from "node:crypto";
import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  areOrdersScoringInputSchema,
  batchOrdersInputSchema,
  calculateMarketPriceInputSchema,
  cancelIntentInputSchema,
  estimateLimitFillInputSchema,
  estimateMarketFillInputSchema,
  isOrderScoringInputSchema,
  orderIntentInputSchema,
  postOrderResponseSchema,
  postSignedOrderInputSchema,
  signOrderInputSchema,
  type CancelIntentInput,
  type AreOrdersScoringInput,
  type BatchOrdersInput,
  type BatchSubmissionResult,
  type CalculateMarketPriceInput,
  type ClobOrder,
  type ErrorEnvelope,
  type EstimatedFill,
  type EstimateLimitFillInput,
  type EstimateMarketFillInput,
  type ExecutionToolResult,
  type IsOrderScoringInput,
  type ParsedCancelIntent,
  type ParsedOrderIntent,
  type PostOrderResponse,
  type PostSignedOrderInput,
  type SignOrderInput,
  type SignedOrderResult,
  type ValidationIssue,
  type ValidationResult,
} from "polymarket-schemas";
import {
  PolymarketApiError,
  mapPolymarketOrderErrorMsg,
  normalizePolymarketError,
} from "../../core/errors.js";
import { firstString, getRecord } from "../../core/json.js";
import { normalizeClobOrder, normalizeOrders } from "../../normalizers/clob-auth.js";
import { normalizeOrderBook, observedAt } from "../../normalizers/clob-market-data.js";
import { clobAuthSdkCall, clobSdkCall } from "./sdk.js";

const MIN_NOTIONAL = 1;
const PRICE_EPSILON = 1e-9;

type PriceLevel = { price: string; size: string };
type EnrichedOrderIntent = ParsedOrderIntent & { tick_size?: "0.1" | "0.01" | "0.001" | "0.0001"; neg_risk?: boolean };
type ApprovalBounds = { max_total_cost?: number; max_avg_price?: number; aggregate_max_total_cost?: number; max_intent_count?: number };
type BaseExecutionResult = Pick<
  ExecutionToolResult,
  "execution_mode" | "live_submission_enabled" | "client_order_id" | "strategy_intent_id" | "validation_result" | "warnings"
>;

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function hashPreview(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

function placeholderClientOrderId(prefix: string, value: unknown): string {
  return `${prefix}-${hashPreview(value).slice(0, 16)}`;
}

function baseResult(
  intent: Pick<ParsedOrderIntent | ParsedCancelIntent, "execution_mode" | "client_order_id" | "strategy_intent_id">,
  liveEnabled: boolean,
  validationResult: ValidationResult,
): BaseExecutionResult {
  return {
    execution_mode: intent.execution_mode,
    live_submission_enabled: liveEnabled,
    client_order_id: intent.client_order_id ?? placeholderClientOrderId("intent", intent),
    strategy_intent_id: intent.strategy_intent_id,
    validation_result: validationResult,
    warnings: validationResult.warnings.map((warning) => warning.message),
  };
}

function issue(message: string, field?: string, severity: "error" | "warning" = "error"): ValidationIssue {
  return { field, message, severity };
}

function validationResult(errors: ValidationIssue[], warnings: ValidationIssue[] = []): ValidationResult {
  return { ok: errors.length === 0, errors, warnings };
}

function applyOrderResponseError(
  raw: Record<string, unknown>,
): { error?: ErrorEnvelope; submitted: boolean } {
  if (raw.success !== false) {
    return { submitted: true };
  }

  const errorMsg = firstString(raw.errorMsg, raw.error_msg, raw.message);
  const mapped = mapPolymarketOrderErrorMsg(errorMsg);
  const error = new PolymarketApiError({
    message: errorMsg ?? "Polymarket order submission failed.",
    type: mapped.type,
    retryable: mapped.retryable,
    details: {
      code: mapped.code,
      errorMsg,
    },
  });

  return {
    submitted: false,
    error: normalizePolymarketError(error),
  };
}

function normalizePostOrderResponse(rawResponse: unknown): PostOrderResponse {
  const raw = getRecord(rawResponse);
  const orderResponseError = applyOrderResponseError(raw);
  return postOrderResponseSchema.parse({
    ...raw,
    success: raw.success !== false,
    orderID: firstString(raw.orderID, raw.order_id, raw.id),
    status: firstString(raw.status),
    takingAmount: firstString(raw.takingAmount, raw.taking_amount),
    makingAmount: firstString(raw.makingAmount, raw.making_amount),
    transactionsHashes: Array.isArray(raw.transactionsHashes)
      ? raw.transactionsHashes
      : Array.isArray(raw.transaction_hashes)
        ? raw.transaction_hashes
        : [],
    observed_at: observedAt(),
    error: orderResponseError.error,
  });
}

function numberLevel(level: PriceLevel): { price: number; size: number } | undefined {
  const price = Number(level.price);
  const size = Number(level.size);
  if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || size <= 0) {
    return undefined;
  }
  return { price, size };
}

function sortedLevels(levels: PriceLevel[], side: "BUY" | "SELL"): Array<{ price: number; size: number }> {
  const normalized = levels
    .map(numberLevel)
    .filter((level): level is { price: number; size: number } => level !== undefined);
  return normalized.sort((a, b) => (side === "BUY" ? a.price - b.price : b.price - a.price));
}

function isPriceOnTick(price: number, tickSize: string): boolean {
  const tick = Number(tickSize);
  if (!Number.isFinite(tick) || tick <= 0) return false;
  const units = price / tick;
  return Math.abs(units - Math.round(units)) < PRICE_EPSILON;
}

function tickSizeFor(intent: ParsedOrderIntent, fallback?: string): "0.1" | "0.01" | "0.001" | "0.0001" | undefined {
  const value = intent.tick_size ?? fallback;
  return value === "0.1" || value === "0.01" || value === "0.001" || value === "0.0001"
    ? value
    : undefined;
}

async function readTickSize(tokenId: string, config: PolymarketConfig): Promise<string | undefined> {
  try {
    return await clobSdkCall("getTickSize", (client) => client.getTickSize(tokenId), config);
  } catch {
    return undefined;
  }
}

async function readNegRisk(tokenId: string, config: PolymarketConfig): Promise<boolean | undefined> {
  try {
    return await clobSdkCall("getNegRisk", (client) => client.getNegRisk(tokenId), config);
  } catch {
    return undefined;
  }
}

async function readOrderBook(tokenId: string, config: PolymarketConfig) {
  const raw = await clobSdkCall("getOrderBook", (client) => client.getOrderBook(tokenId), config);
  return normalizeOrderBook(raw);
}

async function addBalanceWarnings(intent: ParsedOrderIntent, warnings: ValidationIssue[], config: PolymarketConfig): Promise<void> {
  if (!config.hasApiCredentials) {
    warnings.push(issue("Balance and allowance checks skipped because authenticated CLOB credentials are not configured.", "credentials", "warning"));
    return;
  }

  try {
    const raw = await clobAuthSdkCall(
      "getBalanceAllowance",
      (client) =>
        client.getBalanceAllowance({
          asset_type: intent.side === "BUY" ? AssetType.COLLATERAL : AssetType.CONDITIONAL,
          token_id: intent.side === "SELL" ? intent.token_id : undefined,
        }),
      config,
    );
    const record = getRecord(raw);
    const balance = Number(record.balance);
    const allowance = Number(record.allowance);
    const required =
      intent.side === "BUY"
        ? intent.order_kind === "MARKET"
          ? intent.amount
          : intent.size !== undefined && intent.price !== undefined
            ? intent.size * intent.price
            : undefined
        : intent.order_kind === "MARKET"
          ? intent.amount
          : intent.size;

    if (required !== undefined) {
      if (Number.isFinite(balance) && balance < required) {
        warnings.push(issue("Configured account balance appears insufficient for this intent.", "balance", "warning"));
      }
      if (Number.isFinite(allowance) && allowance < required) {
        warnings.push(issue("Configured account allowance appears insufficient for this intent.", "allowance", "warning"));
      }
    }
  } catch {
    warnings.push(issue("Balance and allowance checks were unavailable.", "balance", "warning"));
  }
}

async function validateParsedOrderIntent(
  intent: ParsedOrderIntent,
  config: PolymarketConfig,
  options: { checkBalances?: boolean } = {},
): Promise<{ validation_result: ValidationResult; intent: EnrichedOrderIntent; warnings: string[] }> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const book = await readOrderBook(intent.token_id, config).catch(() => undefined);
  const tick = tickSizeFor(intent, book?.tick_size) ?? tickSizeFor(intent, await readTickSize(intent.token_id, config));
  const negRisk = intent.neg_risk ?? book?.neg_risk ?? (await readNegRisk(intent.token_id, config));

  if (!tick) {
    warnings.push(issue("Market tick size could not be resolved; SDK order creation may reject this intent.", "tick_size", "warning"));
  } else if (intent.price !== undefined && !isPriceOnTick(intent.price, tick)) {
    errors.push(issue(`Price precision does not match tick size ${tick}.`, "price"));
  }

  const minOrderSize = Number(book?.min_order_size);
  if (intent.size !== undefined && Number.isFinite(minOrderSize) && intent.size < minOrderSize) {
    errors.push(issue(`Size is below Polymarket min order size ${minOrderSize}.`, "size"));
  }

  const notional =
    intent.order_kind === "LIMIT" && intent.size !== undefined && intent.price !== undefined
      ? intent.size * intent.price
      : intent.side === "BUY"
        ? intent.amount
        : intent.price !== undefined && intent.amount !== undefined
          ? intent.amount * intent.price
          : undefined;
  if (notional !== undefined && notional < MIN_NOTIONAL) {
    errors.push(issue(`Order notional is below configured minimum ${MIN_NOTIONAL}.`, intent.order_kind === "MARKET" ? "amount" : "size"));
  }

  if (intent.order_type === "GTD" && intent.expiration !== undefined) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (intent.expiration < nowSeconds + 90) {
      warnings.push(issue("GTD expiration is within 30 seconds of the 60-second security threshold; small clock skew may cause rejection.", "expiration", "warning"));
    }
  }

  if (book === undefined) {
    warnings.push(issue("Order book could not be fetched during validation.", "token_id", "warning"));
  }

  if (options.checkBalances) {
    await addBalanceWarnings(intent, warnings, config);
  }

  return {
    validation_result: validationResult(errors, warnings),
    intent: { ...intent, tick_size: tick, neg_risk: negRisk },
    warnings: warnings.map((warning) => warning.message),
  };
}

export async function validateOrderIntent(input: unknown, config: PolymarketConfig = getConfig()): Promise<ExecutionToolResult> {
  const parsed = orderIntentInputSchema.safeParse(input);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((zodIssue) => issue(zodIssue.message, zodIssue.path.join(".")));
    const result = validationResult(errors);
    return {
      ...baseResult({ execution_mode: "dry_run", client_order_id: undefined, strategy_intent_id: undefined }, false, result),
      approval_required: false,
      approval_status: "not_required",
      submitted: false,
      canceled: false,
      error: normalizePolymarketError(parsed.error),
    };
  }

  const validation = await validateParsedOrderIntent(parsed.data.intent, config, { checkBalances: true });
  return {
    ...baseResult(parsed.data.intent, config.liveTradingEnabled, validation.validation_result),
    approval_required: parsed.data.intent.execution_mode === "live",
    approval_status: "not_required",
    warnings: validation.warnings,
    submitted: false,
    canceled: false,
  };
}

function estimateAgainstBook(
  levels: Array<{ price: number; size: number }>,
  side: "BUY" | "SELL",
  target: { shares?: number; amount?: number },
  guardPrice?: number,
  bookHash?: string,
): EstimatedFill {
  let remainingShares = target.shares;
  let remainingAmount = target.amount;
  let filledShares = 0;
  let totalCost = 0;
  let worst: number | undefined;

  for (const level of levels) {
    if (guardPrice !== undefined && (side === "BUY" ? level.price > guardPrice : level.price < guardPrice)) {
      break;
    }

    const levelShares =
      remainingAmount !== undefined
        ? Math.min(level.size, remainingAmount / level.price)
        : Math.min(level.size, remainingShares ?? 0);
    if (levelShares <= 0) break;

    filledShares += levelShares;
    totalCost += levelShares * level.price;
    worst = level.price;

    if (remainingAmount !== undefined) {
      remainingAmount -= levelShares * level.price;
      if (remainingAmount <= PRICE_EPSILON) break;
    } else if (remainingShares !== undefined) {
      remainingShares -= levelShares;
      if (remainingShares <= PRICE_EPSILON) break;
    }
  }

  const average = filledShares > 0 ? totalCost / filledShares : undefined;
  return {
    immediate_fill_size: filledShares,
    average_execution_price: average,
    worst_execution_price: worst,
    total_cost: totalCost,
    unfilled_size: remainingShares !== undefined ? Math.max(0, remainingShares) : 0,
    unfilled_amount: remainingAmount !== undefined ? Math.max(0, remainingAmount) : 0,
    book_hash: bookHash,
    rests_on_book: false,
    crosses_spread: filledShares > 0,
  };
}

export async function estimateLimitFill(
  input: EstimateLimitFillInput,
  config: PolymarketConfig = getConfig(),
): Promise<EstimatedFill> {
  const parsed = estimateLimitFillInputSchema.parse(input);
  const book = await readOrderBook(parsed.token_id, config);
  const bookSide = parsed.side === "BUY" ? book.asks : book.bids;
  const levels = sortedLevels(bookSide, parsed.side);
  const estimate = estimateAgainstBook(levels, parsed.side, { shares: parsed.size }, parsed.price, book.hash);
  const bestOpposing = parsed.side === "BUY" ? Number(book.best_ask) : Number(book.best_bid);
  return {
    ...estimate,
    rests_on_book: estimate.immediate_fill_size < parsed.size,
    crosses_spread: Number.isFinite(bestOpposing) ? (parsed.side === "BUY" ? parsed.price >= bestOpposing : parsed.price <= bestOpposing) : estimate.crosses_spread,
    price_impact_bps:
      estimate.average_execution_price !== undefined && Number.isFinite(bestOpposing) && bestOpposing > 0
        ? Math.abs((estimate.average_execution_price - bestOpposing) / bestOpposing) * 10000
        : undefined,
  };
}

export async function estimateMarketFill(
  input: EstimateMarketFillInput,
  config: PolymarketConfig = getConfig(),
): Promise<EstimatedFill> {
  const parsed = estimateMarketFillInputSchema.parse(input);
  const book = await readOrderBook(parsed.token_id, config);
  const bookSide = parsed.side === "BUY" ? book.asks : book.bids;
  const levels = sortedLevels(bookSide, parsed.side);
  const estimate = estimateAgainstBook(
    levels,
    parsed.side,
    parsed.side === "BUY" && parsed.amount !== undefined
      ? { amount: parsed.amount }
      : { shares: parsed.size ?? parsed.amount },
    parsed.price,
    book.hash,
  );
  const bestOpposing = parsed.side === "BUY" ? Number(book.best_ask) : Number(book.best_bid);
  return {
    ...estimate,
    price_impact_bps:
      estimate.average_execution_price !== undefined && Number.isFinite(bestOpposing) && bestOpposing > 0
        ? Math.abs((estimate.average_execution_price - bestOpposing) / bestOpposing) * 10000
        : undefined,
  };
}

export async function createOrderPreview(input: CancelIntentInput | { intent: ParsedOrderIntent } | unknown, config: PolymarketConfig = getConfig()): Promise<ExecutionToolResult> {
  const parsed = orderIntentInputSchema.parse(input);
  const validation = await validateParsedOrderIntent(parsed.intent, config, { checkBalances: true });
  if (!validation.validation_result.ok) {
    const previewHash = hashPreview({
      intent: validation.intent,
      validation_result: validation.validation_result,
    });
    return {
      ...baseResult(parsed.intent, config.liveTradingEnabled, validation.validation_result),
      approval_required: parsed.intent.execution_mode === "live",
      approval_status: "not_required",
      warnings: validation.warnings,
      preview_hash: previewHash,
      submitted: false,
      canceled: false,
    };
  }

  const estimatedFill =
    parsed.intent.order_kind === "LIMIT"
      ? await estimateLimitFill(
          {
            token_id: parsed.intent.token_id,
            side: parsed.intent.side,
            price: parsed.intent.price ?? 0,
            size: parsed.intent.size ?? 0,
          },
          config,
        )
      : await estimateMarketFill(
          {
            token_id: parsed.intent.token_id,
            side: parsed.intent.side,
            price: parsed.intent.price,
            ...(parsed.intent.side === "BUY"
              ? { amount: parsed.intent.amount }
              : { size: parsed.intent.amount }),
            order_type: parsed.intent.order_type === "FAK" ? "FAK" : "FOK",
          },
          config,
        );
  const previewHash = hashPreview({
    intent: validation.intent,
    estimatedFill,
    validation_result: validation.validation_result,
  });

  return {
    ...baseResult(parsed.intent, config.liveTradingEnabled, validation.validation_result),
    approval_required: parsed.intent.execution_mode === "live",
    approval_status: "not_required",
    estimated_fill: estimatedFill,
    warnings: [
      ...validation.warnings,
      ...(estimatedFill.immediate_fill_size === 0 ? ["No immediate fill is estimated from the current book."] : []),
      ...(estimatedFill.unfilled_size > 0 || estimatedFill.unfilled_amount > 0 ? ["Order may partially fill or leave remainder."] : []),
    ],
    preview_hash: previewHash,
    submitted: false,
    canceled: false,
  };
}

async function openOrdersForCancel(intent: ParsedCancelIntent, config: PolymarketConfig): Promise<ClobOrder[]> {
  if (intent.cancel_scope === "single") {
    const raw = await clobAuthSdkCall("getOpenOrders", (client) => client.getOpenOrders({ id: intent.order_id }, true), config);
    return normalizeOrders(raw);
  }

  const params =
    intent.cancel_scope === "market"
      ? { market: intent.market_id }
      : intent.cancel_scope === "token"
        ? { asset_id: intent.token_id }
        : undefined;
  const raw = await clobAuthSdkCall("getOpenOrders", (client) => client.getOpenOrders(params, true), config);
  const orders = normalizeOrders(raw);

  if (intent.cancel_scope === "multiple" && intent.order_ids) {
    const orderIds = new Set(intent.order_ids);
    return orders.filter((order) => order.id !== undefined && orderIds.has(order.id));
  }
  return orders;
}

function validateCancelIntent(intent: ParsedCancelIntent, targets: ClobOrder[], config: PolymarketConfig): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  if (intent.cancel_scope === "all" && !config.allowCancelAll) {
    errors.push(issue("cancel_scope=all is disabled unless ALLOW_CANCEL_ALL=true.", "cancel_scope"));
  }
  if (targets.length === 0) {
    errors.push(issue("No matching open orders were found for the cancel intent.", "cancel_scope"));
  }
  if (intent.cancel_scope === "multiple" && intent.order_ids && targets.length !== new Set(intent.order_ids).size) {
    warnings.push(issue("Some requested order ids are not currently open.", "order_ids", "warning"));
  }
  return validationResult(errors, warnings);
}

export async function buildCancelPreview(input: unknown, config: PolymarketConfig = getConfig()): Promise<ExecutionToolResult> {
  const parsed = cancelIntentInputSchema.parse(input);
  const targets = await openOrdersForCancel(parsed.intent, config);
  const result = validateCancelIntent(parsed.intent, targets, config);
  const previewHash = hashPreview({
    intent: parsed.intent,
    target_order_ids: targets.map((order) => order.id).sort(),
    validation_result: result,
  });
  return {
    ...baseResult(parsed.intent, config.liveCancelEnabled, result),
    approval_required: parsed.intent.execution_mode === "live",
    approval_status: "not_required",
    warnings: result.warnings.map((warning) => warning.message),
    preview_hash: previewHash,
    submitted: false,
    canceled: false,
    polymarket_response: { target_orders: targets, target_count: targets.length },
  };
}

function ensureLiveOrderAllowed(config: PolymarketConfig): void {
  if (config.executionMode === "disabled" || !config.liveTradingEnabled) {
    throw new PolymarketApiError({
      message: "Live order submission is disabled. Set POLYMARKET_EXECUTION_MODE and LIVE_TRADING_ENABLED=true to enable.",
      type: "permission_error",
      retryable: false,
      details: { executionMode: config.executionMode, liveTradingEnabled: config.liveTradingEnabled },
    });
  }
}

function ensureLiveCancelAllowed(config: PolymarketConfig, scope: ParsedCancelIntent["cancel_scope"]): void {
  if (config.executionMode === "disabled" || !config.liveCancelEnabled) {
    throw new PolymarketApiError({
      message: "Live order cancellation is disabled. Set POLYMARKET_EXECUTION_MODE and LIVE_CANCEL_ENABLED=true to enable.",
      type: "permission_error",
      retryable: false,
      details: { executionMode: config.executionMode, liveCancelEnabled: config.liveCancelEnabled },
    });
  }
  if (scope === "all" && !config.allowCancelAll) {
    throw new PolymarketApiError({
      message: "Cancel all is disabled unless ALLOW_CANCEL_ALL=true.",
      type: "permission_error",
      retryable: false,
      details: { allowCancelAll: config.allowCancelAll },
    });
  }
}

function boundsSatisfied(preview: ExecutionToolResult, bounds: ApprovalBounds): boolean {
  const hasExplicitBounds = bounds.max_total_cost !== undefined || bounds.max_avg_price !== undefined;
  if (!hasExplicitBounds) return false;

  const fill = preview.estimated_fill;
  if (!fill) return true;
  if (bounds.max_total_cost !== undefined && fill.total_cost > bounds.max_total_cost) return false;
  if (
    bounds.max_avg_price !== undefined &&
    fill.average_execution_price !== undefined &&
    fill.average_execution_price > bounds.max_avg_price
  ) {
    return false;
  }
  return true;
}

function orderTypeFor(value: ParsedOrderIntent["order_type"]): OrderType {
  return OrderType[value];
}

async function createSignedOrderForIntent(orderIntent: EnrichedOrderIntent, config: PolymarketConfig): Promise<unknown> {
  return clobAuthSdkCall(
    orderIntent.order_kind === "LIMIT" ? "createOrder" : "createMarketOrder",
    (client) => {
      const options = { tickSize: orderIntent.tick_size, negRisk: orderIntent.neg_risk };
      if (orderIntent.order_kind === "LIMIT") {
        return client.createOrder(
          {
            tokenID: orderIntent.token_id,
            price: orderIntent.price,
            size: orderIntent.size,
            side: orderIntent.side,
            expiration: orderIntent.expiration,
          } as never,
          options as never,
        );
      }
      return client.createMarketOrder(
        {
          tokenID: orderIntent.token_id,
          price: orderIntent.price,
          amount: orderIntent.amount,
          side: orderIntent.side,
          orderType: orderTypeFor(orderIntent.order_type),
        } as never,
        options as never,
      );
    },
    config,
  );
}

async function syncBalanceAllowanceForOrder(intent: EnrichedOrderIntent, config: PolymarketConfig): Promise<void> {
  await clobAuthSdkCall(
    "updateBalanceAllowance",
    (client) =>
      client.updateBalanceAllowance({
        asset_type: intent.side === "BUY" ? AssetType.COLLATERAL : AssetType.CONDITIONAL,
        token_id: intent.side === "SELL" ? intent.token_id : undefined,
      }),
    config,
  );
}

async function syncBalanceAllowanceForBatch(intents: EnrichedOrderIntent[], config: PolymarketConfig): Promise<void> {
  await clobAuthSdkCall(
    "updateBalanceAllowance",
    (client) =>
      client.updateBalanceAllowance({
        asset_type: AssetType.COLLATERAL,
      }),
    config,
  );
  const firstSell = intents.find((intent) => intent.side === "SELL");
  if (firstSell) {
    await syncBalanceAllowanceForOrder(firstSell, config);
  }
}

export async function signOrder(
  input: SignOrderInput,
  config: PolymarketConfig = getConfig(),
): Promise<SignedOrderResult> {
  const parsed = signOrderInputSchema.parse(input);
  const intent = { ...parsed.intent, execution_mode: "dry_run" as const };
  const validation = await validateParsedOrderIntent(intent, config);
  if (!validation.validation_result.ok) {
    throw new PolymarketApiError({
      message: "Order intent validation failed; signing is blocked.",
      type: "validation_error",
      retryable: false,
      details: { validation_result: validation.validation_result },
    });
  }

  const signedOrder = await createSignedOrderForIntent(validation.intent, config);
  return {
    signed_order: signedOrder as Record<string, unknown>,
    owner: config.apiCredentials?.key ?? "",
    order_kind: validation.intent.order_kind,
    order_type: validation.intent.order_type,
    tick_size: validation.intent.tick_size,
    neg_risk: validation.intent.neg_risk,
    builder_code: config.hasBuilderCode ? config.builderCode : undefined,
    observed_at: observedAt(),
  };
}

export async function postSignedOrder(
  input: PostSignedOrderInput,
  config: PolymarketConfig = getConfig(),
): Promise<PostOrderResponse> {
  const parsed = postSignedOrderInputSchema.parse(input);
  if (parsed.execution_mode !== "live") {
    return postOrderResponseSchema.parse({
      success: false,
      errorMsg: "Dry run; signed order was not posted.",
      transactionsHashes: [],
      observed_at: observedAt(),
    });
  }

  ensureLiveOrderAllowed(config);
  const rawResponse = await clobAuthSdkCall(
    "postOrder",
    (client) =>
      client.postOrder(
        parsed.signed_order as never,
        orderTypeFor(parsed.order_type),
        parsed.post_only,
        parsed.defer_exec,
      ),
    config,
  );
  return normalizePostOrderResponse(rawResponse);
}

export async function submitOrderAfterApprovalCore(
  input: unknown,
  approvedPreviewHash: string,
  bounds: ApprovalBounds = {},
  config: PolymarketConfig = getConfig(),
): Promise<ExecutionToolResult> {
  const parsed = orderIntentInputSchema.parse(input);
  const intent = parsed.intent;
  const preview = await createOrderPreview({ intent }, config);

  try {
    ensureLiveOrderAllowed(config);
    if (intent.execution_mode !== "live") {
      throw new PolymarketApiError({ message: "submit_order_after_approval requires execution_mode=live.", type: "validation_error", retryable: false });
    }
    if (!preview.validation_result.ok) {
      throw new PolymarketApiError({ message: "Order intent validation failed.", type: "validation_error", retryable: false, details: { validation_result: preview.validation_result } });
    }
    if (preview.preview_hash !== approvedPreviewHash && !boundsSatisfied(preview, bounds)) {
      throw new PolymarketApiError({ message: "Fresh preview does not match approval and is not covered by explicit approved bounds.", type: "permission_error", retryable: false, details: { approvedPreviewHash, freshPreviewHash: preview.preview_hash } });
    }
    const finalValidation = await validateParsedOrderIntent(intent, config);
    if (!finalValidation.validation_result.ok) {
      throw new PolymarketApiError({ message: "Final order validation failed.", type: "validation_error", retryable: false, details: { validation_result: finalValidation.validation_result } });
    }
    const orderIntent = finalValidation.intent;

    await syncBalanceAllowanceForOrder(orderIntent, config);

    const rawResponse = await clobAuthSdkCall(
      orderIntent.order_kind === "LIMIT" ? "createAndPostOrder" : "createAndPostMarketOrder",
      (client) => {
        const options = { tickSize: orderIntent.tick_size, negRisk: orderIntent.neg_risk };
        if (orderIntent.order_kind === "LIMIT") {
          return client.createAndPostOrder(
            {
              tokenID: orderIntent.token_id,
              price: orderIntent.price,
              size: orderIntent.size,
              side: orderIntent.side,
              expiration: orderIntent.expiration,
            } as never,
            options as never,
            orderTypeFor(orderIntent.order_type) as never,
            orderIntent.post_only === true,
          );
        }
        return client.createAndPostMarketOrder(
          {
            tokenID: orderIntent.token_id,
            price: orderIntent.price,
            amount: orderIntent.amount,
            side: orderIntent.side,
            orderType: orderTypeFor(orderIntent.order_type),
          } as never,
          options as never,
          orderTypeFor(orderIntent.order_type) as never,
        );
      },
      config,
    );

    const raw = getRecord(rawResponse);
    const orderResponseError = applyOrderResponseError(raw);
    return {
      ...preview,
      approval_status: "accepted",
      submitted: orderResponseError.submitted,
      canceled: false,
      error: orderResponseError.error,
      polymarket_response: {
        ...raw,
        order_id: firstString(raw.orderID, raw.order_id, raw.id),
        status: firstString(raw.status),
        observed_at: observedAt(),
      },
    };
  } catch (error) {
    return {
      ...preview,
      approval_status: "failed",
      submitted: false,
      canceled: false,
      error: normalizePolymarketError(error),
    };
  }
}

function batchBoundsSatisfied(previews: ExecutionToolResult[], bounds: ApprovalBounds): boolean {
  if (bounds.max_intent_count !== undefined && previews.length > bounds.max_intent_count) {
    return false;
  }
  if (bounds.aggregate_max_total_cost === undefined) {
    return false;
  }
  const aggregateCost = previews.reduce((sum, preview) => sum + (preview.estimated_fill?.total_cost ?? 0), 0);
  return aggregateCost <= bounds.aggregate_max_total_cost;
}

function batchHashForPreviews(previews: ExecutionToolResult[]): string {
  return hashPreview({ intents: previews.map((preview) => preview.preview_hash) });
}

export async function createBatchOrdersPreview(
  input: BatchOrdersInput,
  config: PolymarketConfig = getConfig(),
): Promise<{ batch_hash: string; previews: ExecutionToolResult[]; observed_at: string }> {
  const parsed = batchOrdersInputSchema.parse(input);
  const previews = await Promise.all(parsed.intents.map((intent) => createOrderPreview({ intent }, config)));
  return {
    batch_hash: batchHashForPreviews(previews),
    previews,
    observed_at: observedAt(),
  };
}

export async function submitBatchOrdersAfterApprovalCore(
  input: BatchOrdersInput,
  approvedBatchHash: string,
  bounds: ApprovalBounds = {},
  config: PolymarketConfig = getConfig(),
): Promise<BatchSubmissionResult> {
  const parsed = batchOrdersInputSchema.parse(input);
  const batchPreview = await createBatchOrdersPreview(parsed, config);
  const previews = batchPreview.previews;
  const batchHash = batchPreview.batch_hash;

  try {
    ensureLiveOrderAllowed(config);
    if (parsed.intents.some((intent) => intent.execution_mode !== "live")) {
      throw new PolymarketApiError({
        message: "submit_batch_orders_after_approval requires every intent to use execution_mode=live.",
        type: "validation_error",
        retryable: false,
      });
    }
    const invalidPreview = previews.find((preview) => !preview.validation_result.ok);
    if (invalidPreview) {
      throw new PolymarketApiError({
        message: "One or more order previews failed validation; batch submission is blocked.",
        type: "validation_error",
        retryable: false,
        details: { validation_result: invalidPreview.validation_result },
      });
    }
    if (batchHash !== approvedBatchHash && !batchBoundsSatisfied(previews, bounds)) {
      throw new PolymarketApiError({
        message: "Fresh batch preview does not match approval and is not covered by explicit approved bounds.",
        type: "permission_error",
        retryable: false,
        details: { approvedBatchHash, freshBatchHash: batchHash },
      });
    }

    const finalValidations = await Promise.all(parsed.intents.map((intent) => validateParsedOrderIntent(intent, config)));
    const failedValidation = finalValidations.find((validation) => !validation.validation_result.ok);
    if (failedValidation) {
      throw new PolymarketApiError({
        message: "Final batch order validation failed.",
        type: "validation_error",
        retryable: false,
        details: { validation_result: failedValidation.validation_result },
      });
    }
    const orderIntents = finalValidations.map((validation) => validation.intent);

    await syncBalanceAllowanceForBatch(orderIntents, config);
    const signedOrders = await Promise.all(orderIntents.map((intent) => createSignedOrderForIntent(intent, config)));
    const args = signedOrders.map((order, index) => ({
      order,
      orderType: orderTypeFor(orderIntents[index]?.order_type ?? "GTC"),
    }));

    const rawResponse = await clobAuthSdkCall(
      "postOrders",
      (client) => client.postOrders(args as never, parsed.post_only, parsed.defer_exec),
      config,
    );
    const rawItems = Array.isArray(rawResponse) ? rawResponse : [rawResponse];
    const responses = previews.map((preview, index) => {
      const response = normalizePostOrderResponse(rawItems[index] ?? {});
      return {
        preview,
        response,
        error: response.error,
      };
    });
    const failedCount = responses.filter((item) => item.error !== undefined || item.response.success === false).length;

    return {
      batch_hash: batchHash,
      intents: responses,
      aggregate: {
        submitted_count: responses.length - failedCount,
        failed_count: failedCount,
      },
      observed_at: observedAt(),
    };
  } catch (error) {
    const normalized = normalizePolymarketError(error);
    return {
      batch_hash: batchHash,
      intents: previews.map((preview) => ({ preview, error: normalized })),
      aggregate: {
        submitted_count: 0,
        failed_count: previews.length,
      },
      observed_at: observedAt(),
    };
  }
}

export async function cancelOrderAfterApprovalCore(
  input: unknown,
  approvedPreviewHash: string,
  config: PolymarketConfig = getConfig(),
): Promise<ExecutionToolResult> {
  const parsed = cancelIntentInputSchema.parse(input);
  const intent = parsed.intent;
  const preview = await buildCancelPreview({ intent }, config);

  try {
    ensureLiveCancelAllowed(config, intent.cancel_scope);
    if (intent.execution_mode !== "live") {
      throw new PolymarketApiError({ message: "cancel_order_after_approval requires execution_mode=live.", type: "validation_error", retryable: false });
    }
    if (!preview.validation_result.ok) {
      throw new PolymarketApiError({ message: "Cancel intent validation failed.", type: "validation_error", retryable: false, details: { validation_result: preview.validation_result } });
    }
    if (preview.preview_hash !== approvedPreviewHash) {
      throw new PolymarketApiError({ message: "Fresh cancel preview does not match approval.", type: "permission_error", retryable: false, details: { approvedPreviewHash, freshPreviewHash: preview.preview_hash } });
    }

    const targets = getRecord(preview.polymarket_response).target_orders;
    const targetOrders = Array.isArray(targets) ? targets.map(normalizeClobOrder) : [];
    const rawResponse = await clobAuthSdkCall(
      "cancelOrders",
      (client) => {
        if (intent.cancel_scope === "single") {
          return client.cancelOrder({ orderID: intent.order_id ?? "" });
        }
        if (intent.cancel_scope === "multiple") {
          return client.cancelOrders(intent.order_ids ?? []);
        }
        if (intent.cancel_scope === "market" || intent.cancel_scope === "token") {
          return client.cancelMarketOrders({
            market: intent.market_id,
            asset_id: intent.token_id,
          } as OrderMarketCancelParams);
        }
        return client.cancelAll();
      },
      config,
    );

    return {
      ...preview,
      approval_status: "accepted",
      submitted: false,
      canceled: true,
      polymarket_response: {
        response: rawResponse,
        target_order_ids: targetOrders.map((order) => order.id).filter((id): id is string => id !== undefined),
        observed_at: observedAt(),
      },
    };
  } catch (error) {
    return {
      ...preview,
      approval_status: "failed",
      submitted: false,
      canceled: false,
      error: normalizePolymarketError(error),
    };
  }
}

export async function isOrderScoring(
  input: IsOrderScoringInput,
  config: PolymarketConfig = getConfig(),
): Promise<{ scoring: boolean; observed_at: string }> {
  const parsed = isOrderScoringInputSchema.parse(input);
  const raw = await clobAuthSdkCall(
    "isOrderScoring",
    (client) => client.isOrderScoring({ order_id: parsed.order_id }),
    config,
  );
  const record = getRecord(raw);
  return {
    scoring: record.scoring === true,
    observed_at: observedAt(),
  };
}

export async function areOrdersScoring(
  input: AreOrdersScoringInput,
  config: PolymarketConfig = getConfig(),
): Promise<{ scoring: Record<string, boolean>; observed_at: string }> {
  const parsed = areOrdersScoringInputSchema.parse(input);
  const raw = await clobAuthSdkCall(
    "areOrdersScoring",
    (client) => client.areOrdersScoring({ orderIds: parsed.order_ids }),
    config,
  );
  return {
    scoring: getRecord(raw) as Record<string, boolean>,
    observed_at: observedAt(),
  };
}

export async function calculateMarketPrice(
  input: CalculateMarketPriceInput,
  config: PolymarketConfig = getConfig(),
): Promise<{ price: number; observed_at: string }> {
  const parsed = calculateMarketPriceInputSchema.parse(input);
  const price = await clobSdkCall(
    "calculateMarketPrice",
    (client) =>
      client.calculateMarketPrice(
        parsed.token_id,
        parsed.side === "BUY" ? Side.BUY : Side.SELL,
        parsed.amount,
        parsed.order_type ? orderTypeFor(parsed.order_type) : undefined,
      ),
    config,
  );
  return {
    price,
    observed_at: observedAt(),
  };
}
