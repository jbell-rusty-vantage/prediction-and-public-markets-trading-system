import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  listMarketsInputSchema,
  marketByIdInputSchema,
  marketBySlugInputSchema,
  type ListMarketsInput,
  type Market,
  type MarketByIdInput,
  type MarketBySlugInput,
} from "polymarket-schemas";
import { extractItems } from "../../core/json.js";
import { normalizeMarket } from "../../normalizers/gamma.js";
import { paginationParams } from "./events.js";
import { gammaGet } from "./http.js";

// TODO move to surfaces/gamma/markets.ts.
export async function listMarkets(
  input: ListMarketsInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<Market[]> {
  const parsed = listMarketsInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    (parsed.after_cursor ?? parsed.cursor) ? "/markets/keyset" : "/markets",
    {
      ...paginationParams(parsed),
      active: parsed.active,
      closed: parsed.closed,
      archived: parsed.archived,
      tag_id: parsed.tag_id,
      slug: parsed.slug,
      condition_ids: parsed.condition_ids,
      clob_token_ids: parsed.clob_token_ids,
      include_tag: parsed.include_tag,
    },
  );

  return extractItems(raw).map(normalizeMarket);
}

// TODO move to surfaces/gamma/markets.ts.
export async function getMarketById(
  input: MarketByIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<Market> {
  const parsed = marketByIdInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    `/markets/${encodeURIComponent(String(parsed.id))}`,
    {
      include_tag: parsed.include_tag,
    },
  );

  return normalizeMarket(raw);
}

// TODO move to surfaces/gamma/markets.ts.
export async function getMarketBySlug(
  input: MarketBySlugInput,
  config: PolymarketConfig = getConfig(),
): Promise<Market> {
  const parsed = marketBySlugInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    `/markets/slug/${encodeURIComponent(parsed.slug)}`,
    {
      include_tag: parsed.include_tag,
    },
  );

  return normalizeMarket(raw);
}
