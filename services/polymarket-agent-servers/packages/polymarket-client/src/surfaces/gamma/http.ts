import { type PolymarketConfig } from "polymarket-config";
import { DEFAULT_RETRIES, DEFAULT_TIMEOUT_MS, type QueryParams } from "../../core/rate-limiter.js";
import { fetchJson } from "../../core/fetch-json.js";
import { buildUrl } from "../../core/url.js";

export function gammaGet<T>(
  config: PolymarketConfig,
  path: string,
  params?: QueryParams,
): Promise<T> {
  return fetchJson<T>(buildUrl(config.gammaBaseUrl, path, params), {
    rateLimitGroup: "gamma",
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retries: DEFAULT_RETRIES,
  });
}
