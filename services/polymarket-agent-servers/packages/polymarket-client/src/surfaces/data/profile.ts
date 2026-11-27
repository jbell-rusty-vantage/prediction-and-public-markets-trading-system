import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  closedPositionsInputSchema,
  currentPositionsInputSchema,
  publicProfileInputSchema,
  totalMarketsTradedInputSchema,
  totalPositionValueInputSchema,
  tradesForUserOrMarketsInputSchema,
  userActivityInputSchema,
  type ClosedPositionsInput,
  type CurrentPositionsInput,
  type PublicProfile,
  type PublicProfileInput,
  type PublicTrade,
  type TotalMarketsTraded,
  type TotalMarketsTradedInput,
  type TotalPositionValue,
  type TotalPositionValueInput,
  type TradesForUserOrMarketsInput,
  type UserActivity,
  type UserActivityInput,
  type UserPosition,
} from "polymarket-schemas";
import { extractItems } from "../../core/json.js";
import { PolymarketApiError } from "../../core/errors.js";
import {
  normalizePublicProfile,
  normalizePublicTrade,
  normalizeTotalMarketsTraded,
  normalizeTotalPositionValue,
  normalizeUserActivity,
  normalizeUserPosition,
} from "../../normalizers/profile-data.js";
import { gammaGet } from "../gamma/http.js";
import { dataGet } from "./http.js";

function normalizeWallet(address: string): string {
  return address.trim().toLowerCase();
}

function firstItemOrRaw(raw: unknown): unknown {
  const items = extractItems(raw);
  return items[0] ?? raw;
}

// TODO move to surfaces/data/profile.ts after the package is split by surface.
export async function getPublicProfile(
  input: PublicProfileInput,
  config: PolymarketConfig = getConfig(),
): Promise<PublicProfile | null> {
  const parsed = publicProfileInputSchema.parse(input);

  try {
    const raw = await gammaGet<unknown>(config, "/public-profile", {
      address: normalizeWallet(parsed.address),
    });
    return normalizePublicProfile(raw);
  } catch (error) {
    if (error instanceof PolymarketApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

// TODO move to surfaces/data/positions.ts.
export async function getCurrentPositions(
  input: CurrentPositionsInput,
  config: PolymarketConfig = getConfig(),
): Promise<UserPosition[]> {
  const parsed = currentPositionsInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/positions", {
    user: normalizeWallet(parsed.user),
    market: parsed.market,
    eventId: parsed.eventId,
    sizeThreshold: parsed.sizeThreshold,
    redeemable: parsed.redeemable,
    mergeable: parsed.mergeable,
    limit: parsed.limit,
    offset: parsed.offset,
    sortBy: parsed.sortBy,
    sortDirection: parsed.sortDirection,
    title: parsed.title,
  });

  return extractItems(raw).map(normalizeUserPosition);
}

// TODO move to surfaces/data/positions.ts.
export async function getClosedPositions(
  input: ClosedPositionsInput,
  config: PolymarketConfig = getConfig(),
): Promise<UserPosition[]> {
  const parsed = closedPositionsInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/closed-positions", {
    user: normalizeWallet(parsed.user),
    market: parsed.market,
    title: parsed.title,
    eventId: parsed.eventId,
    limit: parsed.limit,
    offset: parsed.offset,
    sortBy: parsed.sortBy,
    sortDirection: parsed.sortDirection,
  });

  return extractItems(raw).map(normalizeUserPosition);
}

// TODO move to surfaces/data/activity.ts.
export async function getUserActivity(
  input: UserActivityInput,
  config: PolymarketConfig = getConfig(),
): Promise<UserActivity[]> {
  const parsed = userActivityInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/activity", {
    limit: parsed.limit,
    offset: parsed.offset,
    user: normalizeWallet(parsed.user),
    market: parsed.market,
    eventId: parsed.eventId,
    type: parsed.type,
    start: parsed.start,
    end: parsed.end,
    sortBy: parsed.sortBy,
    sortDirection: parsed.sortDirection,
    side: parsed.side,
  });

  return extractItems(raw).map(normalizeUserActivity);
}

// TODO move to surfaces/data/positions.ts.
export async function getTotalPositionValue(
  input: TotalPositionValueInput,
  config: PolymarketConfig = getConfig(),
): Promise<TotalPositionValue> {
  const parsed = totalPositionValueInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/value", {
    user: normalizeWallet(parsed.user),
    market: parsed.market,
  });

  return normalizeTotalPositionValue(firstItemOrRaw(raw));
}

// TODO move to surfaces/data/trades.ts.
export async function getTradesForUserOrMarkets(
  input: TradesForUserOrMarketsInput,
  config: PolymarketConfig = getConfig(),
): Promise<PublicTrade[]> {
  const parsed = tradesForUserOrMarketsInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/trades", {
    limit: parsed.limit,
    offset: parsed.offset,
    takerOnly: parsed.takerOnly,
    filterType: parsed.filterType,
    filterAmount: parsed.filterAmount,
    market: parsed.market,
    eventId: parsed.eventId,
    user: parsed.user ? normalizeWallet(parsed.user) : undefined,
    side: parsed.side,
  });

  return extractItems(raw).map(normalizePublicTrade);
}

// TODO move to surfaces/data/trades.ts.
export async function getTotalMarketsTraded(
  input: TotalMarketsTradedInput,
  config: PolymarketConfig = getConfig(),
): Promise<TotalMarketsTraded> {
  const parsed = totalMarketsTradedInputSchema.parse(input);
  const raw = await dataGet<unknown>(config, "/traded", {
    user: normalizeWallet(parsed.user),
  });

  return normalizeTotalMarketsTraded(firstItemOrRaw(raw));
}
