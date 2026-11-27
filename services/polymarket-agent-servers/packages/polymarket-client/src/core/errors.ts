import { type ErrorType, type ErrorEnvelope } from "polymarket-schemas";
import { ZodError } from "zod";

export const polymarketOrderErrorCodes = [
  "INVALID_ORDER_MIN_TICK_SIZE",
  "INVALID_ORDER_MIN_SIZE",
  "INVALID_ORDER_DUPLICATED",
  "INVALID_ORDER_NOT_ENOUGH_BALANCE",
  "INVALID_ORDER_EXPIRATION",
  "INVALID_POST_ONLY_ORDER_TYPE",
  "INVALID_POST_ONLY_ORDER",
  "FOK_ORDER_NOT_FILLED_ERROR",
  "INVALID_ORDER_ERROR",
  "EXECUTION_ERROR",
  "ORDER_DELAYED",
  "DELAYING_ORDER_ERROR",
  "MARKET_NOT_READY",
] as const;

export type PolymarketOrderErrorCode =
  | (typeof polymarketOrderErrorCodes)[number]
  | "UNKNOWN_ORDER_ERROR";

const orderErrorMappings: Array<{
  substring: (typeof polymarketOrderErrorCodes)[number];
  type: ErrorType;
  retryable: boolean;
}> = [
  { substring: "INVALID_ORDER_MIN_TICK_SIZE", type: "validation_error", retryable: false },
  { substring: "INVALID_ORDER_MIN_SIZE", type: "validation_error", retryable: false },
  { substring: "INVALID_ORDER_DUPLICATED", type: "validation_error", retryable: false },
  { substring: "INVALID_ORDER_NOT_ENOUGH_BALANCE", type: "permission_error", retryable: false },
  { substring: "INVALID_ORDER_EXPIRATION", type: "validation_error", retryable: false },
  { substring: "INVALID_POST_ONLY_ORDER_TYPE", type: "validation_error", retryable: false },
  { substring: "INVALID_POST_ONLY_ORDER", type: "validation_error", retryable: false },
  { substring: "FOK_ORDER_NOT_FILLED_ERROR", type: "validation_error", retryable: false },
  { substring: "INVALID_ORDER_ERROR", type: "upstream_error", retryable: true },
  { substring: "EXECUTION_ERROR", type: "upstream_error", retryable: true },
  { substring: "ORDER_DELAYED", type: "upstream_error", retryable: true },
  { substring: "DELAYING_ORDER_ERROR", type: "upstream_error", retryable: true },
  { substring: "MARKET_NOT_READY", type: "upstream_error", retryable: true },
];

export function mapPolymarketOrderErrorMsg(
  errorMsg: string | undefined,
): { code: PolymarketOrderErrorCode; type: ErrorType; retryable: boolean } {
  const normalized = errorMsg?.toUpperCase() ?? "";
  const mapping = orderErrorMappings.find(({ substring }) => normalized.includes(substring));
  if (!mapping) {
    return { code: "UNKNOWN_ORDER_ERROR", type: "upstream_error", retryable: false };
  }
  return {
    code: mapping.substring,
    type: mapping.type,
    retryable: mapping.retryable,
  };
}

export class PolymarketApiError extends Error {
  readonly status?: number;
  readonly body?: string;
  readonly retryable: boolean;
  readonly type: ErrorType;
  readonly requestId?: string;
  readonly details: Record<string, unknown>;

  constructor(options: {
    message: string;
    type: ErrorType;
    status?: number;
    body?: string;
    retryable: boolean;
    requestId?: string;
    details?: Record<string, unknown>;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "PolymarketApiError";
    this.status = options.status;
    this.body = options.body;
    this.retryable = options.retryable;
    this.type = options.type;
    this.requestId = options.requestId;
    this.details = options.details ?? {};
  }
}

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export function errorTypeForStatus(status: number): ErrorType {
  if (status === 401) return "auth_error";
  if (status === 403) return "permission_error";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  return "upstream_error";
}

function normalizeError(error: unknown): ErrorEnvelope {
  if (error instanceof ZodError) {
    return {
      type: "validation_error",
      message: "Invalid tool input.",
      retryable: false,
      details: { issues: error.issues },
    };
  }

  if (error instanceof PolymarketApiError) {
    return {
      type: error.type,
      message: error.message,
      status: error.status,
      retryable: error.retryable,
      requestId: error.requestId,
      details: error.details,
    };
  }

  return {
    type: "unknown_error",
    message: error instanceof Error ? error.message : String(error),
    retryable: false,
    details: {},
  };
}

export { normalizeError as normalizePolymarketError };
