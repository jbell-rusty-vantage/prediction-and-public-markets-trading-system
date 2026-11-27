import {
  InMemoryRateLimiter,
  EndpointGroup,
  SAFE_BODY_LIMIT,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_RETRIES,
  defaultRateLimiter,
} from "../core/rate-limiter.js";
import {
  PolymarketApiError,
  isRetryableStatus,
  errorTypeForStatus,
} from "./errors.js";
export type FetchJsonInit = RequestInit & {
  timeoutMs?: number;
  retries?: number;
  rateLimitGroup?: EndpointGroup;
  rateLimiter?: InMemoryRateLimiter;
};

function requestIdFromHeaders(headers: Headers): string | undefined {
  return (
    headers.get("x-request-id") ??
    headers.get("cf-ray") ??
    headers.get("x-amzn-requestid") ??
    undefined
  );
}

async function readSafeBody(response: Response): Promise<string | undefined> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json") && !contentType.includes("text")) {
    return undefined;
  }

  const body = await response.text();
  return body.slice(0, SAFE_BODY_LIMIT);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt: number): number {
  return Math.min(1_000 * 2 ** attempt, 5_000);
}

export async function fetchJson<T = unknown>(
  url: string,
  init: FetchJsonInit = {},
): Promise<T> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = DEFAULT_RETRIES,
    rateLimitGroup,
    rateLimiter = defaultRateLimiter,
    signal,
    ...requestInit
  } = init;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (rateLimitGroup) {
      await rateLimiter.acquire(rateLimitGroup);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const abortListener = () => controller.abort();
    signal?.addEventListener("abort", abortListener, { once: true });

    try {
      const response = await fetch(url, {
        ...requestInit,
        signal: controller.signal,
        headers: {
          accept: "application/json",
          ...requestInit.headers,
        },
      });

      if (!response.ok) {
        const body = await readSafeBody(response);
        const retryable = isRetryableStatus(response.status);
        const error = new PolymarketApiError({
          message: `${requestInit.method ?? "GET"} ${url} failed with ${response.status}`,
          type: errorTypeForStatus(response.status),
          status: response.status,
          body,
          retryable,
          requestId: requestIdFromHeaders(response.headers),
          details: { url, method: requestInit.method ?? "GET", body },
        });

        if (retryable && attempt < retries) {
          await sleep(backoffMs(attempt));
          continue;
        }

        throw error;
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof PolymarketApiError) {
        throw error;
      }

      const aborted = controller.signal.aborted;
      const apiError = new PolymarketApiError({
        message: aborted
          ? `${requestInit.method ?? "GET"} ${url} timed out`
          : `${requestInit.method ?? "GET"} ${url} failed`,
        type: aborted ? "timeout" : "network_error",
        retryable: attempt < retries,
        details: { url, method: requestInit.method ?? "GET" },
        cause: error,
      });

      if (apiError.retryable) {
        await sleep(backoffMs(attempt));
        continue;
      }

      throw apiError;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abortListener);
    }
  }

  throw new PolymarketApiError({
    message: `${init.method ?? "GET"} ${url} failed after retries`,
    type: "unknown_error",
    retryable: false,
    details: { url, method: init.method ?? "GET" },
  });
}
