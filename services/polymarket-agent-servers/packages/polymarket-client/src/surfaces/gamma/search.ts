import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  searchPolymarketInputSchema,
  type ParsedSearchPolymarketInput,
  type SearchPolymarketInput,
  type SearchResult,
} from "polymarket-schemas";
import { normalizeSearchResult } from "../../normalizers/gamma.js";
import { gammaGet } from "./http.js";

export async function searchPolymarket(
  input: SearchPolymarketInput,
  config: PolymarketConfig = getConfig(),
): Promise<SearchResult> {
  const parsed: ParsedSearchPolymarketInput =
    searchPolymarketInputSchema.parse(input);
  const raw = await gammaGet<unknown>(config, "/public-search", {
    q: parsed.q,
    limit: parsed.limit,
    limit_per_type: parsed.limit_per_type,
    page: parsed.page,
    active: parsed.active,
    closed: parsed.closed,
    archived: parsed.archived,
    cache: parsed.cache,
    events_status: parsed.events_status,
    events_tag: parsed.events_tag ?? parsed.tag ?? parsed.category,
    keep_closed_markets: parsed.keep_closed_markets,
    sort: parsed.sort,
    ascending: parsed.ascending,
    search_tags: parsed.search_tags,
    search_profiles: parsed.search_profiles,
    recurrence: parsed.recurrence,
    exclude_tag_id: parsed.exclude_tag_id,
    optimized: parsed.optimized,
  });

  return normalizeSearchResult(parsed.q, raw);
}
