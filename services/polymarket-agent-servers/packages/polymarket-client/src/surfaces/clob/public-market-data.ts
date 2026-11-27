import {
  type BookParams,
  type MarketDetails,
  type MarketPrice,
  type OrderBookSummary,
  type PriceHistoryFilterParams,
} from "@polymarket/clob-client-v2";
import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  batchPriceRequestInputSchema,
  batchTokenInputSchema,
  conditionIdInputSchema,
  emptyInputSchema,
  getMarketPriceInputSchema,
  getOrderBooksInputSchema,
  pricesHistoryInputSchema,
  tokenIdInputSchema,
  type BatchPriceRequestInput,
  type BatchTokenInput,
  type ClobMarketInfo,
  type ConditionIdInput,
  type FeeRate,
  type GetMarketPriceInput,
  type GetOrderBooksInput,
  type NormalizedOrderBook,
  type NormalizedPrice,
  type PriceHistoryPoint,
  type PricesHistoryInput,
  type TickSize,
  type TokenIdInput,
} from "polymarket-schemas";
import { PolymarketApiError } from "../../core/errors.js";
import {
  extractPriceHistory,
  normalizeBatchPriceLike,
  normalizeClobMarketInfo,
  normalizeHistoryPoint,
  normalizeOrderBook,
  normalizePriceLike,
  observedAt,
} from "../../normalizers/clob-market-data.js";
import { clobSdkCall } from "./sdk.js";

// TODO move to surfaces/clob/public-market-data.ts:
// CLOB public server time, order book, price, spread, history, fee, tick, and market-info functions.
export async function getServerTime(
  input: Record<string, never> = {},
  config: PolymarketConfig = getConfig(),
): Promise<{ timestamp: number; observed_at: string }> {
  emptyInputSchema.parse(input);
  const timestamp = await clobSdkCall(
    "getServerTime",
    (client) => client.getServerTime(),
    config,
  );
  return { timestamp, observed_at: observedAt() };
}

export async function getOrderBook(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedOrderBook> {
  const parsed = tokenIdInputSchema.parse(input);
  const raw = await clobSdkCall<OrderBookSummary>(
    "getOrderBook",
    (client) => client.getOrderBook(parsed.token_id),
    config,
  );
  return normalizeOrderBook(raw);
}

export async function getOrderBooks(
  input: GetOrderBooksInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedOrderBook[]> {
  const parsed = getOrderBooksInputSchema.parse(input);
  const raw = await clobSdkCall<OrderBookSummary[]>(
    "getOrderBooks",
    (client) =>
      client.getOrderBooks(
        parsed.books.map((book) => ({
          token_id: book.token_id,
        })) as unknown as BookParams[],
      ),
    config,
  );
  return raw.map(normalizeOrderBook);
}

export async function getMarketPrice(
  input: GetMarketPriceInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice> {
  const parsed = getMarketPriceInputSchema.parse(input);
  const raw = await clobSdkCall<unknown>(
    "getPrice",
    (client) => client.getPrice(parsed.token_id, parsed.side),
    config,
  );
  return normalizePriceLike(parsed.token_id, raw, "price", parsed.side);
}

export async function getMarketPrices(
  input: BatchPriceRequestInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice[]> {
  const parsed = batchPriceRequestInputSchema.parse(input);
  const raw = await clobSdkCall<unknown>(
    "getPrices",
    (client) => client.getPrices(parsed.prices as BookParams[]),
    config,
  );
  return normalizeBatchPriceLike(parsed.prices, raw, "price");
}

export async function getMidpointPrice(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice> {
  const parsed = tokenIdInputSchema.parse(input);
  const raw = await clobSdkCall<unknown>(
    "getMidpoint",
    (client) => client.getMidpoint(parsed.token_id),
    config,
  );
  return normalizePriceLike(parsed.token_id, raw, "midpoint");
}

export async function getMidpointPrices(
  input: BatchTokenInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice[]> {
  const parsed = batchTokenInputSchema.parse(input);
  const requests = parsed.tokens.map((token) => ({ token_id: token.token_id }));
  const raw = await clobSdkCall<unknown>(
    "getMidpoints",
    (client) => client.getMidpoints(requests as unknown as BookParams[]),
    config,
  );
  return normalizeBatchPriceLike(requests, raw, "midpoint");
}

export async function getSpread(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice> {
  const parsed = tokenIdInputSchema.parse(input);
  const raw = await clobSdkCall<unknown>(
    "getSpread",
    (client) => client.getSpread(parsed.token_id),
    config,
  );
  return normalizePriceLike(parsed.token_id, raw, "spread");
}

export async function getSpreads(
  input: BatchTokenInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice[]> {
  const parsed = batchTokenInputSchema.parse(input);
  const requests = parsed.tokens.map((token) => ({ token_id: token.token_id }));
  const raw = await clobSdkCall<unknown>(
    "getSpreads",
    (client) => client.getSpreads(requests as unknown as BookParams[]),
    config,
  );
  return normalizeBatchPriceLike(requests, raw, "spread");
}

export async function getLastTradePrice(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice> {
  const parsed = tokenIdInputSchema.parse(input);
  const raw = await clobSdkCall<unknown>(
    "getLastTradePrice",
    (client) => client.getLastTradePrice(parsed.token_id),
    config,
  );
  return normalizePriceLike(parsed.token_id, raw, "price");
}

export async function getLastTradePrices(
  input: BatchTokenInput,
  config: PolymarketConfig = getConfig(),
): Promise<NormalizedPrice[]> {
  const parsed = batchTokenInputSchema.parse(input);
  const requests = parsed.tokens.map((token) => ({ token_id: token.token_id }));
  const raw = await clobSdkCall<unknown>(
    "getLastTradesPrices",
    (client) => client.getLastTradesPrices(requests as unknown as BookParams[]),
    config,
  );
  return normalizeBatchPriceLike(requests, raw, "price");
}

export async function getPricesHistory(
  input: PricesHistoryInput,
  config: PolymarketConfig = getConfig(),
): Promise<PriceHistoryPoint[]> {
  const parsed = pricesHistoryInputSchema.parse(input);
  const raw = await clobSdkCall<MarketPrice[] | { history?: MarketPrice[] }>(
    "getPricesHistory",
    (client) => client.getPricesHistory(parsed as PriceHistoryFilterParams),
    config,
  );
  return extractPriceHistory(raw).map((point) =>
    normalizeHistoryPoint(parsed.market, point),
  );
}

export async function getFeeRate(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<FeeRate> {
  const parsed = tokenIdInputSchema.parse(input);
  const baseFee = await clobSdkCall<number>(
    "getFeeRateBps",
    (client) => client.getFeeRateBps(parsed.token_id),
    config,
  );
  return {
    token_id: parsed.token_id,
    base_fee: baseFee,
    observed_at: observedAt(),
  };
}

export async function getTickSize(
  input: TokenIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<TickSize> {
  const parsed = tokenIdInputSchema.parse(input);
  const tickSize = await clobSdkCall<string>(
    "getTickSize",
    (client) => client.getTickSize(parsed.token_id),
    config,
  );
  return {
    token_id: parsed.token_id,
    minimum_tick_size: tickSize,
    observed_at: observedAt(),
  };
}

export async function getClobMarketInfo(
  input: ConditionIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<ClobMarketInfo> {
  const parsed = conditionIdInputSchema.parse(input);
  const raw = await clobSdkCall<MarketDetails>(
    "getClobMarketInfo",
    (client) => client.getClobMarketInfo(parsed.condition_id),
    config,
  );
  const normalized = normalizeClobMarketInfo(raw);
  if (!normalized.condition_id) {
    throw new PolymarketApiError({
      message: "CLOB market info response did not include condition id.",
      type: "upstream_error",
      retryable: true,
      details: { response: raw },
    });
  }
  return normalized;
}
