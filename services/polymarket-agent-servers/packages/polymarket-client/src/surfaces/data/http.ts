import { type PolymarketConfig } from "polymarket-config";
import { fetchJson } from "../../core/fetch-json.js";
import { DEFAULT_RETRIES, DEFAULT_TIMEOUT_MS, type QueryParams } from "../../core/rate-limiter.js";
import { buildUrl } from "../../core/url.js";

export function dataGet<T>(
  config: PolymarketConfig,
  path: string,
  params?: QueryParams,
): Promise<T> {
  return fetchJson<T>(buildUrl(config.dataBaseUrl, path, params), {
    rateLimitGroup: "data",
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retries: DEFAULT_RETRIES,
  });
}
