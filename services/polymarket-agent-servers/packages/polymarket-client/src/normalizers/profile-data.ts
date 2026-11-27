import {
  type PublicProfile,
  type PublicTrade,
  type TotalMarketsTraded,
  type TotalPositionValue,
  type UserActivity,
  type UserPosition,
} from "polymarket-schemas";
import { boolValue, firstString, getRecord, stringValue } from "../core/json.js";

type NumericValue = string | number | undefined;

function numericValue(...values: unknown[]): NumericValue {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const stringified = stringValue(value);
    if (stringified) return stringified;
  }
  return undefined;
}

function intValue(...values: unknown[]): number | undefined {
  const value = numericValue(...values);
  if (typeof value === "number") return Math.trunc(value);
  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

function profileRecord(rawProfile: unknown): Record<string, unknown> {
  const raw = getRecord(rawProfile);
  const nested = getRecord(raw.profile);
  return Object.keys(nested).length > 0 ? nested : raw;
}

export function normalizePublicProfile(rawProfile: unknown): PublicProfile | null {
  const raw = profileRecord(rawProfile);
  if (Object.keys(raw).length === 0) return null;

  return {
    ...raw,
    address: firstString(raw.address, raw.user, raw.userAddress, raw.user_address, raw.proxyWallet, raw.proxy_wallet),
    proxyWallet: firstString(raw.proxyWallet, raw.proxy_wallet),
    username: firstString(raw.username, raw.userName, raw.user_name, raw.handle),
    name: firstString(raw.name, raw.displayName, raw.display_name),
    pseudonym: firstString(raw.pseudonym),
    bio: firstString(raw.bio, raw.description),
    image: firstString(raw.image, raw.imageUrl, raw.image_url),
    avatar: firstString(raw.avatar, raw.avatarUrl, raw.avatar_url),
    createdAt: firstString(raw.createdAt, raw.created_at),
  };
}

export function normalizeUserPosition(rawPosition: unknown): UserPosition {
  const raw = getRecord(rawPosition);
  return {
    ...raw,
    user: firstString(raw.user, raw.address, raw.userAddress, raw.user_address),
    market: firstString(raw.market, raw.marketId, raw.market_id, raw.conditionId, raw.condition_id),
    eventId: firstString(raw.eventId, raw.event_id),
    conditionId: firstString(raw.conditionId, raw.condition_id),
    tokenId: firstString(raw.tokenId, raw.token_id, raw.asset, raw.asset_id),
    title: firstString(raw.title, raw.marketTitle, raw.market_title, raw.question),
    outcome: firstString(raw.outcome, raw.outcomeName, raw.outcome_name),
    size: numericValue(raw.size, raw.balance),
    value: numericValue(raw.value, raw.currentValue, raw.current_value),
    initialValue: numericValue(raw.initialValue, raw.initial_value),
    currentValue: numericValue(raw.currentValue, raw.current_value, raw.value),
    cashPnl: numericValue(raw.cashPnl, raw.cash_pnl, raw.realizedPnl, raw.realized_pnl),
    percentPnl: numericValue(raw.percentPnl, raw.percent_pnl),
    avgPrice: numericValue(raw.avgPrice, raw.avg_price, raw.averagePrice, raw.average_price),
    currentPrice: numericValue(raw.currentPrice, raw.current_price, raw.price),
    redeemable: boolValue(raw.redeemable),
    mergeable: boolValue(raw.mergeable),
  };
}

export function normalizeUserActivity(rawActivity: unknown): UserActivity {
  const raw = getRecord(rawActivity);
  return {
    ...raw,
    user: firstString(raw.user, raw.address, raw.userAddress, raw.user_address),
    market: firstString(raw.market, raw.marketId, raw.market_id, raw.conditionId, raw.condition_id),
    eventId: firstString(raw.eventId, raw.event_id),
    conditionId: firstString(raw.conditionId, raw.condition_id),
    tokenId: firstString(raw.tokenId, raw.token_id, raw.asset, raw.asset_id),
    title: firstString(raw.title, raw.marketTitle, raw.market_title, raw.question),
    outcome: firstString(raw.outcome, raw.outcomeName, raw.outcome_name),
    type: firstString(raw.type, raw.activityType, raw.activity_type),
    side: firstString(raw.side),
    size: numericValue(raw.size, raw.shares, raw.amount),
    price: numericValue(raw.price),
    value: numericValue(raw.value, raw.usdcSize, raw.usdc_size),
    timestamp: numericValue(raw.timestamp, raw.time),
    createdAt: firstString(raw.createdAt, raw.created_at),
    transactionHash: firstString(raw.transactionHash, raw.transaction_hash, raw.txHash, raw.tx_hash),
  };
}

export function normalizeTotalPositionValue(rawValue: unknown): TotalPositionValue {
  const raw = getRecord(rawValue);
  return {
    ...raw,
    user: firstString(raw.user, raw.address, raw.userAddress, raw.user_address),
    market: firstString(raw.market, raw.marketId, raw.market_id),
    value: numericValue(raw.value, raw.totalValue, raw.total_value),
    totalValue: numericValue(raw.totalValue, raw.total_value, raw.value),
  };
}

export function normalizePublicTrade(rawTrade: unknown): PublicTrade {
  const raw = getRecord(rawTrade);
  return {
    ...raw,
    id: firstString(raw.id, raw.tradeId, raw.trade_id),
    user: firstString(raw.user, raw.address, raw.userAddress, raw.user_address, raw.maker, raw.taker),
    market: firstString(raw.market, raw.marketId, raw.market_id, raw.conditionId, raw.condition_id),
    eventId: firstString(raw.eventId, raw.event_id),
    conditionId: firstString(raw.conditionId, raw.condition_id),
    tokenId: firstString(raw.tokenId, raw.token_id, raw.asset, raw.asset_id),
    outcome: firstString(raw.outcome, raw.outcomeName, raw.outcome_name),
    side: firstString(raw.side),
    size: numericValue(raw.size, raw.shares, raw.amount),
    price: numericValue(raw.price),
    value: numericValue(raw.value, raw.usdcSize, raw.usdc_size),
    timestamp: numericValue(raw.timestamp, raw.time),
    transactionHash: firstString(raw.transactionHash, raw.transaction_hash, raw.txHash, raw.tx_hash),
  };
}

export function normalizeTotalMarketsTraded(rawCount: unknown): TotalMarketsTraded {
  if (typeof rawCount === "number" || typeof rawCount === "string") {
    const count = intValue(rawCount);
    return {
      count,
      totalMarketsTraded: count,
    };
  }

  const raw = getRecord(rawCount);
  const count = intValue(raw.count, raw.total, raw.totalMarketsTraded, raw.total_markets_traded, raw.traded);
  return {
    ...raw,
    user: firstString(raw.user, raw.address, raw.userAddress, raw.user_address),
    count,
    totalMarketsTraded: count,
  };
}
