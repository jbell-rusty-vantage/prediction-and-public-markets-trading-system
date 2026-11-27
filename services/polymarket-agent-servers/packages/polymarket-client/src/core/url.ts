import { type QueryParams } from "../core/rate-limiter.js";

export function buildUrl(
  baseUrl: string,
  path: string,
  params: QueryParams = {},
): string {
  const url = new URL(path, baseUrl);

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        url.searchParams.append(key, String(item));
      }
      continue;
    }

    url.searchParams.set(key, String(value));
  }

  return url.toString();
}
