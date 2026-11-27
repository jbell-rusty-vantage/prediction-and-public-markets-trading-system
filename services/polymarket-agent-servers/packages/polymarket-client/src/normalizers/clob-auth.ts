import {
  type BalanceAllowance,
  type ClobOrder,
  type ClobTrade,
  type ClobTradesPage,
  type HeartbeatResponse,
} from "polymarket-schemas";
import { asRecords, firstString, getRecord } from "../core/json.js";
import { observedAt } from "./clob-market-data.js";

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((item) => firstString(item)).filter((item): item is string => item !== undefined)
    : [];
}

export function keyFingerprint(key: string): string {
  if (key.length <= 10) {
    return `${key.slice(0, 2)}...`;
  }
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

export function normalizeClobOrder(rawOrder: unknown): ClobOrder {
  const raw = getRecord(rawOrder);
  return {
    id: firstString(raw.id, raw.order_id, raw.orderID),
    status: firstString(raw.status),
    owner: firstString(raw.owner),
    maker_address: firstString(raw.maker_address, raw.maker),
    market: firstString(raw.market),
    asset_id: firstString(raw.asset_id, raw.assetId, raw.token_id),
    side: firstString(raw.side),
    original_size: firstString(raw.original_size, raw.originalSize),
    size_matched: firstString(raw.size_matched, raw.sizeMatched),
    price: firstString(raw.price),
    associate_trades: stringArray(raw.associate_trades),
    outcome: firstString(raw.outcome),
    created_at: numberValue(raw.created_at),
    expiration: firstString(raw.expiration),
    order_type: firstString(raw.order_type, raw.orderType),
    observed_at: observedAt(),
    ...raw,
  };
}

function normalizeMakerOrders(rawMakerOrders: unknown): unknown[] {
  return Array.isArray(rawMakerOrders) ? rawMakerOrders : [];
}

export function normalizeClobTrade(rawTrade: unknown): ClobTrade {
  const raw = getRecord(rawTrade);
  return {
    id: firstString(raw.id),
    taker_order_id: firstString(raw.taker_order_id, raw.takerOrderId, raw.takerOrderHash),
    market: firstString(raw.market),
    asset_id: firstString(raw.asset_id, raw.assetId, raw.token_id),
    side: firstString(raw.side),
    size: firstString(raw.size),
    fee_rate_bps: firstString(raw.fee_rate_bps, raw.feeRateBps),
    price: firstString(raw.price),
    status: firstString(raw.status),
    match_time: firstString(raw.match_time, raw.matchTime),
    last_update: firstString(raw.last_update, raw.lastUpdate),
    outcome: firstString(raw.outcome),
    bucket_index: numberValue(raw.bucket_index),
    owner: firstString(raw.owner),
    maker_address: firstString(raw.maker_address, raw.maker),
    maker_orders: normalizeMakerOrders(raw.maker_orders),
    transaction_hash: firstString(raw.transaction_hash, raw.transactionHash),
    trader_side: firstString(raw.trader_side, raw.traderSide),
    observed_at: observedAt(),
    ...raw,
  };
}

export function normalizeTradesPage(rawPage: unknown): ClobTradesPage {
  const raw = getRecord(rawPage);
  const trades = Array.isArray(raw.trades)
    ? raw.trades
    : Array.isArray(raw.data)
      ? raw.data
      : Array.isArray(rawPage)
        ? rawPage
        : [];

  return {
    trades: trades.map(normalizeClobTrade),
    next_cursor: firstString(raw.next_cursor),
    limit: numberValue(raw.limit),
    count: numberValue(raw.count),
    observed_at: observedAt(),
  };
}

export function normalizeHeartbeat(rawHeartbeat: unknown): HeartbeatResponse {
  const raw = getRecord(rawHeartbeat);
  return {
    heartbeat_id: firstString(raw.heartbeat_id, raw.heartbeatId),
    error_msg: firstString(raw.error_msg, raw.errorMsg),
    observed_at: observedAt(),
    ...raw,
  };
}

export function normalizeBalanceAllowance(
  assetType: "COLLATERAL" | "CONDITIONAL",
  tokenId: string | undefined,
  rawBalanceAllowance: unknown,
): BalanceAllowance {
  const raw = getRecord(rawBalanceAllowance);
  const allowances = getRecord(raw.allowances);
  const normalizedAllowances = Object.fromEntries(
    Object.entries(allowances)
      .map(([key, value]) => [key, firstString(value)])
      .filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

  return {
    asset_type: assetType,
    token_id: tokenId,
    balance: firstString(raw.balance),
    allowance: firstString(raw.allowance),
    allowances: normalizedAllowances,
    observed_at: observedAt(),
    ...raw,
  };
}

export function normalizeOrders(rawOrders: unknown): ClobOrder[] {
  return asRecords(rawOrders).map(normalizeClobOrder);
}
