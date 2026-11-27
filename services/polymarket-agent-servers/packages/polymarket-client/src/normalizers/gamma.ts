import {
  asRecords,
  getRecord,
  firstString,
  stringArrayFromJsonish,
  boolValue,
  arrayFromJsonish,
} from "../core/json.js";

import { type Market, type Event, type SearchResult } from "polymarket-schemas";

export function normalizeTags(raw: unknown): Array<Record<string, unknown>> {
  return asRecords(raw).map((tag) => ({
    ...tag,
    id: firstString(tag.id),
    label: firstString(tag.label, tag.name),
    name: firstString(tag.name, tag.label),
    slug: firstString(tag.slug),
  }));
}

export function normalizeMarket(rawMarket: unknown): Market {
  const raw = getRecord(rawMarket);
  const event = getRecord(raw.event);
  const tokenIds = [
    ...stringArrayFromJsonish(raw.clobTokenIds),
    ...stringArrayFromJsonish(raw.clob_token_ids),
    ...asRecords(raw.tokens)
      .map((token) => firstString(token.token_id, token.tokenId, token.id))
      .filter((id): id is string => Boolean(id)),
  ];

  return {
    ...raw,
    id: firstString(raw.id),
    slug: firstString(raw.slug),
    question: firstString(raw.question, raw.title),
    title: firstString(raw.title, raw.question),
    active: boolValue(raw.active),
    closed: boolValue(raw.closed),
    archived: boolValue(raw.archived),
    startDate: firstString(raw.startDate, raw.start_date, raw.start_date_iso),
    endDate: firstString(raw.endDate, raw.end_date, raw.end_date_iso),
    resolutionDate: firstString(
      raw.resolutionDate,
      raw.resolution_date,
      raw.resolution_date_iso,
    ),
    eventId: firstString(raw.eventId, raw.event_id, event.id),
    eventSlug: firstString(raw.eventSlug, raw.event_slug, event.slug),
    conditionId: firstString(raw.conditionId, raw.condition_id),
    tokenIds: [...new Set(tokenIds)],
    outcomes: arrayFromJsonish(raw.outcomes),
    volume: (raw.volume ?? raw.volumeNum ?? raw.volume_num) as Market["volume"],
    liquidity: (raw.liquidity ??
      raw.liquidityNum ??
      raw.liquidity_num) as Market["liquidity"],
    tags: normalizeTags(raw.tags),
    category: firstString(raw.category, raw.categorySlug, raw.category_slug),
  };
}

export function normalizeEvent(rawEvent: unknown): Event {
  const raw = getRecord(rawEvent);
  const markets = asRecords(raw.markets).map(normalizeMarket);
  const marketIds = markets
    .map((market) => market.id)
    .filter((id): id is string => Boolean(id));
  const conditionIds = markets
    .map((market) => market.conditionId)
    .filter((id): id is string => Boolean(id));
  const tokenIds = markets.flatMap((market) => market.tokenIds);

  return {
    ...raw,
    id: firstString(raw.id),
    slug: firstString(raw.slug),
    title: firstString(raw.title, raw.question),
    question: firstString(raw.question, raw.title),
    active: boolValue(raw.active),
    closed: boolValue(raw.closed),
    archived: boolValue(raw.archived),
    startDate: firstString(raw.startDate, raw.start_date, raw.start_date_iso),
    endDate: firstString(raw.endDate, raw.end_date, raw.end_date_iso),
    resolutionDate: firstString(
      raw.resolutionDate,
      raw.resolution_date,
      raw.resolution_date_iso,
    ),
    marketIds,
    conditionIds,
    tokenIds: [...new Set(tokenIds)],
    volume: (raw.volume ?? raw.volumeNum ?? raw.volume_num) as Event["volume"],
    liquidity: (raw.liquidity ??
      raw.liquidityNum ??
      raw.liquidity_num) as Event["liquidity"],
    tags: normalizeTags(raw.tags),
    category: firstString(raw.category, raw.categorySlug, raw.category_slug),
    markets,
  };
}

export function normalizeSearchResult(
  query: string,
  rawResult: unknown,
): SearchResult {
  const raw = getRecord(rawResult);
  return {
    ...raw,
    query,
    events: asRecords(raw.events).map(normalizeEvent),
    markets: asRecords(raw.markets).map(normalizeMarket),
    tags: normalizeTags(raw.tags),
    profiles: Array.isArray(raw.profiles) ? raw.profiles : [],
    rawResultKeys: Object.keys(raw),
  };
}
