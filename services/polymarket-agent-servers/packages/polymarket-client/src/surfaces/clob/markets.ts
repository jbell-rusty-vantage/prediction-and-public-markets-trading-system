import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  marketByTokenInputSchema,
  type Market,
  type MarketByTokenInput,
} from "polymarket-schemas";
import { fetchJson } from "../../core/fetch-json.js";
import { getRecord } from "../../core/json.js";
import { DEFAULT_RETRIES, DEFAULT_TIMEOUT_MS } from "../../core/rate-limiter.js";
import { buildUrl } from "../../core/url.js";
import { normalizeMarket } from "../../normalizers/gamma.js";

// TODO move to surfaces/gamma/markets.ts or surfaces/clob/markets.ts.
// This uses the CLOB base URL but returns market lookup metadata by token.
export async function getMarketByToken(
  input: MarketByTokenInput,
  config: PolymarketConfig = getConfig(),
): Promise<Market> {
  const parsed = marketByTokenInputSchema.parse(input);
  const raw = await fetchJson<unknown>(
    buildUrl(
      config.clobBaseUrl,
      `/markets-by-token/${encodeURIComponent(parsed.token_id)}`,
    ),
    {
      rateLimitGroup: "clobPublic",
      timeoutMs: DEFAULT_TIMEOUT_MS,
      retries: DEFAULT_RETRIES,
    },
  );
  const record = getRecord(raw);

  return normalizeMarket({
    ...record,
    conditionId: record.condition_id,
    clobTokenIds: [record.primary_token_id, record.secondary_token_id].filter(
      (tokenId): tokenId is string => typeof tokenId === "string",
    ),
  });
}
