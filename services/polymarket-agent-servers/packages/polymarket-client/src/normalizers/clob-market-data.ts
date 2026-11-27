import { type MarketDetails } from "@polymarket/clob-client-v2";
import {
  type ClobMarketInfo,
  type NormalizedOrderBook,
  type NormalizedPrice,
  type PriceHistoryPoint,
} from "polymarket-schemas";
import { PolymarketApiError } from "../core/errors.js";
import {
  asRecords,
  boolValue,
  firstString,
  getRecord,
  stringValue,
} from "../core/json.js";

export function observedAt(): string {
  return new Date().toISOString();
}

function decimalString(value: unknown): string | undefined {
  const stringified = stringValue(value);
  if (stringified === undefined) return undefined;
  const parsed = Number(stringified);
  return Number.isFinite(parsed) ? stringified : undefined;
}

function bestPrice(
  levels: Array<{ price: string; size: string }>,
  mode: "max" | "min",
): string | undefined {
  let best: string | undefined;
  let bestNumeric: number | undefined;

  for (const level of levels) {
    const numeric = Number(level.price);
    if (!Number.isFinite(numeric)) continue;
    if (
      bestNumeric === undefined ||
      (mode === "max" ? numeric > bestNumeric : numeric < bestNumeric)
    ) {
      bestNumeric = numeric;
      best = level.price;
    }
  }

  return best;
}

function normalizeBookLevel(
  rawLevel: unknown,
): { price: string; size: string } | undefined {
  const raw = getRecord(rawLevel);
  const price = decimalString(raw.price);
  const size = decimalString(raw.size);
  if (!price || !size) {
    return undefined;
  }
  return { price, size };
}

export function normalizeOrderBook(rawBook: unknown): NormalizedOrderBook {
  const raw = getRecord(rawBook);
  const bids = asRecords(raw.bids)
    .map(normalizeBookLevel)
    .filter(
      (level): level is { price: string; size: string } => level !== undefined,
    );
  const asks = asRecords(raw.asks)
    .map(normalizeBookLevel)
    .filter(
      (level): level is { price: string; size: string } => level !== undefined,
    );
  const bestBid = bestPrice(bids, "max");
  const bestAsk = bestPrice(asks, "min");
  const spread =
    bestBid !== undefined &&
    bestAsk !== undefined &&
    Number.isFinite(Number(bestBid)) &&
    Number.isFinite(Number(bestAsk))
      ? String(Number(bestAsk) - Number(bestBid))
      : undefined;
  const tokenId = firstString(raw.asset_id, raw.token_id);

  if (!tokenId) {
    throw new PolymarketApiError({
      message: "CLOB order book response did not include asset_id/token_id.",
      type: "upstream_error",
      retryable: true,
      details: { responseKeys: Object.keys(raw) },
    });
  }

  return {
    market_id: firstString(raw.market, raw.market_id),
    condition_id: firstString(raw.condition_id, raw.market),
    token_id: tokenId,
    bids,
    asks,
    best_bid: bestBid,
    best_ask: bestAsk,
    spread,
    observed_at: observedAt(),
    timestamp: firstString(raw.timestamp),
    hash: firstString(raw.hash),
    last_trade_price: firstString(raw.last_trade_price),
    min_order_size: firstString(raw.min_order_size),
    tick_size: firstString(raw.tick_size),
    neg_risk: boolValue(raw.neg_risk),
  };
}

function rawValueForField(
  raw: Record<string, unknown>,
  field: "price" | "midpoint" | "spread",
): unknown {
  if (field === "midpoint") {
    return raw.midpoint ?? raw.mid ?? raw.price;
  }
  return raw[field];
}

export function normalizePriceLike(
  tokenId: string,
  rawValue: unknown,
  field: "price" | "midpoint" | "spread",
  side?: "BUY" | "SELL",
): NormalizedPrice {
  const raw = getRecord(rawValue);
  const normalized: NormalizedPrice = {
    token_id: firstString(raw.token_id, raw.asset_id) ?? tokenId,
    market_id: firstString(raw.market, raw.market_id),
    condition_id: firstString(raw.condition_id, raw.market),
    side:
      side ??
      (raw.side === "BUY" || raw.side === "SELL" ? raw.side : undefined),
    observed_at: observedAt(),
    timestamp:
      firstString(raw.timestamp) ??
      (typeof raw.timestamp === "number" ? raw.timestamp : undefined),
    raw: rawValue,
  };

  const value = rawValueForField(raw, field);
  if (value !== undefined) {
    normalized[field] = value as string | number;
  }
  if (raw.bid !== undefined) normalized.bid = raw.bid as string | number;
  if (raw.ask !== undefined) normalized.ask = raw.ask as string | number;

  return normalized;
}

function findBatchValue(
  rawBatch: unknown,
  tokenId: string,
  side?: "BUY" | "SELL",
): unknown {
  if (Array.isArray(rawBatch)) {
    return rawBatch.find((item) => {
      const raw = getRecord(item);
      const itemTokenId = firstString(raw.token_id, raw.asset_id);
      const itemSide =
        raw.side === "BUY" || raw.side === "SELL" ? raw.side : undefined;
      return (
        itemTokenId === tokenId &&
        (side === undefined || itemSide === undefined || itemSide === side)
      );
    });
  }

  const raw = getRecord(rawBatch);
  const tokenValue = raw[tokenId];
  if (side && tokenValue && typeof tokenValue === "object") {
    const tokenRecord = getRecord(tokenValue);
    return tokenRecord[side] ?? tokenRecord[side.toLowerCase()] ?? tokenValue;
  }
  return (
    tokenValue ?? raw[`${tokenId}-${side ?? ""}`] ?? raw[tokenId.toLowerCase()]
  );
}

export function normalizeBatchPriceLike(
  requests: Array<{ token_id: string; side?: "BUY" | "SELL" }>,
  rawBatch: unknown,
  field: "price" | "midpoint" | "spread",
): NormalizedPrice[] {
  return requests.map((request, index) => {
    const rawValue =
      findBatchValue(rawBatch, request.token_id, request.side) ??
      (Array.isArray(rawBatch) ? rawBatch[index] : undefined);
    return normalizePriceLike(request.token_id, rawValue, field, request.side);
  });
}

export function normalizeHistoryPoint(
  market: string,
  rawPoint: unknown,
): PriceHistoryPoint {
  const raw = getRecord(rawPoint);
  const price = typeof raw.p === "number" ? raw.p : Number(raw.price ?? raw.p);
  const timestamp =
    typeof raw.t === "number" ? raw.t : Number(raw.timestamp ?? raw.t);

  if (!Number.isFinite(price) || !Number.isFinite(timestamp)) {
    throw new PolymarketApiError({
      message: "CLOB prices-history response contained an invalid point.",
      type: "upstream_error",
      retryable: true,
      details: { point: rawPoint },
    });
  }

  return {
    token_id: firstString(raw.token_id, raw.asset_id, market),
    market_id: firstString(raw.market, raw.market_id),
    condition_id: firstString(raw.condition_id),
    price,
    timestamp,
    observed_at: observedAt(),
  };
}

export function extractPriceHistory(rawHistory: unknown): unknown[] {
  if (Array.isArray(rawHistory)) {
    return rawHistory;
  }

  const raw = getRecord(rawHistory);
  for (const key of ["history", "data", "prices"]) {
    if (Array.isArray(raw[key])) {
      return raw[key];
    }
  }

  throw new PolymarketApiError({
    message: "CLOB prices-history response did not include a history array.",
    type: "upstream_error",
    retryable: true,
    details: { responseKeys: Object.keys(raw) },
  });
}

export function normalizeClobMarketInfo(rawInfo: MarketDetails): ClobMarketInfo {
  const raw = getRecord(rawInfo);
  const tokens = asRecords(raw.t)
    .map((token) => ({
      token_id: firstString(token.t, token.token_id, token.asset_id) ?? "",
      outcome: firstString(token.o, token.outcome),
    }))
    .filter((token) => token.token_id.length > 0);
  const feeDetails = getRecord(raw.fd);

  return {
    condition_id: firstString(raw.c, raw.condition_id) ?? "",
    tokens,
    minimum_tick_size: raw.mts as string | number | undefined,
    neg_risk: boolValue(raw.nr),
    fee_rate: typeof feeDetails.r === "number" ? feeDetails.r : undefined,
    fee_exponent: typeof feeDetails.e === "number" ? feeDetails.e : undefined,
    maker_base_fee: typeof raw.mbf === "number" ? raw.mbf : undefined,
    taker_base_fee: typeof raw.tbf === "number" ? raw.tbf : undefined,
    observed_at: observedAt(),
  };
}
