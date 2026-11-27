import { Chain, ClobClient, SignatureTypeV2 } from "@polymarket/clob-client-v2-canary";
import { type PolymarketConfig } from "polymarket-config";
import { createWalletClient, http, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { polygon } from "viem/chains";
import {
  PolymarketApiError,
  errorTypeForStatus,
  isRetryableStatus,
} from "../../core/errors.js";
import { getRecord } from "../../core/json.js";
import { defaultRateLimiter } from "../../core/rate-limiter.js";

function createPublicClobClient(config: PolymarketConfig): ClobClient {
  return new ClobClient({
    host: config.clobBaseUrl,
    chain: config.chainId as Chain,
    retryOnError: false,
    throwOnError: true,
  });
}

function statusFromUnknown(error: unknown): number | undefined {
  const record = getRecord(error);
  if (typeof record.status === "number") return record.status;
  const response = getRecord(record.response);
  return typeof response.status === "number" ? response.status : undefined;
}

function sdkErrorBody(error: unknown): unknown {
  const record = getRecord(error);
  if (record.data !== undefined) return record.data;
  const response = getRecord(getRecord(error).response);
  return response.data;
}

function sdkErrorMessage(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  return rawMessage
    .replace(/POLYMARKET_API_KEY=[^\s]+/g, "POLYMARKET_API_KEY=[redacted]")
    .replace(/POLYMARKET_API_SECRET=[^\s]+/g, "POLYMARKET_API_SECRET=[redacted]")
    .replace(/POLYMARKET_API_PASSPHRASE=[^\s]+/g, "POLYMARKET_API_PASSPHRASE=[redacted]");
}

function createSigner(config: PolymarketConfig) {
  if (!config.privateKey) {
    throw new PolymarketApiError({
      message: "POLYMARKET_PRIVATE_KEY is required for CLOB signer initialization.",
      type: "unauthenticated",
      retryable: false,
      details: { missing: ["POLYMARKET_PRIVATE_KEY"] },
    });
  }

  const account = privateKeyToAccount(config.privateKey);
  return createWalletClient({
    account,
    chain: polygon,
    transport: http(config.rpcUrl),
  });
}

export function hasCompleteApiCredentials(config: PolymarketConfig): boolean {
  return config.hasApiCredentials && config.apiCredentials !== undefined;
}

export function createL1ClobClient(config: PolymarketConfig): ClobClient {
  if (!config.privateKey) {
    throw new PolymarketApiError({
      message: "POLYMARKET_PRIVATE_KEY is required for L1 CLOB authentication.",
      type: "unauthenticated",
      retryable: false,
      details: { missing: ["POLYMARKET_PRIVATE_KEY"] },
    });
  }

  return new ClobClient({
    host: config.clobBaseUrl,
    chain: config.chainId as Chain,
    signer: createSigner(config),
    retryOnError: false,
    throwOnError: true,
  });
}

export function createAuthenticatedClobClient(config: PolymarketConfig): ClobClient {
  const missing: string[] = [];
  if (!config.privateKey) missing.push("POLYMARKET_PRIVATE_KEY");
  if (!config.apiCredentials?.key) missing.push("POLYMARKET_API_KEY");
  if (!config.apiCredentials?.secret) missing.push("POLYMARKET_API_SECRET");
  if (!config.apiCredentials?.passphrase) missing.push("POLYMARKET_API_PASSPHRASE");

  if (missing.length > 0) {
    throw new PolymarketApiError({
      message: "Authenticated CLOB reads require private key and L2 API credentials.",
      type: "unauthenticated",
      retryable: false,
      details: { missing },
    });
  }

  if (config.funderAddress && !isAddress(config.funderAddress)) {
    throw new PolymarketApiError({
      message: "Configured CLOB funder address must be a valid EVM address when set.",
      type: "validation_error",
      retryable: false,
      details: { env: config.depositWalletAddress ? "POLYMARKET_DEPOSIT_WALLET_ADDRESS" : "POLYMARKET_FUNDER_ADDRESS" },
    });
  }

  if (config.signatureType === SignatureTypeV2.POLY_1271 && !config.funderAddress) {
    throw new PolymarketApiError({
      message: "Deposit-wallet CLOB auth requires POLYMARKET_DEPOSIT_WALLET_ADDRESS.",
      type: "unauthenticated",
      retryable: false,
      details: { missing: ["POLYMARKET_DEPOSIT_WALLET_ADDRESS"], signatureType: config.signatureType },
    });
  }

  const builderConfig = config.hasBuilderCode
    ? { builderCode: config.builderCode }
    : undefined;

  return new ClobClient({
    host: config.clobBaseUrl,
    chain: config.chainId as Chain,
    signer: createSigner(config),
    creds: config.apiCredentials,
    signatureType: config.signatureType as never,
    funderAddress: config.funderAddress || undefined,
    builderConfig,
    retryOnError: false,
    throwOnError: true,
  });
}

export async function withoutSdkRequestLogging<T>(operation: () => Promise<T>): Promise<T> {
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].startsWith("[CLOB Client] request error")
    ) {
      return;
    }

    originalConsoleError(...args);
  };

  try {
    return await operation();
  } finally {
    console.error = originalConsoleError;
  }
}

export async function clobSdkCall<T>(
  operation: string,
  call: (client: ClobClient) => Promise<T>,
  config: PolymarketConfig,
): Promise<T> {
  await defaultRateLimiter.acquire("clobPublic");

  try {
    return await call(createPublicClobClient(config));
  } catch (error) {
    if (error instanceof PolymarketApiError) {
      throw error;
    }

    const status = statusFromUnknown(error);
    const retryable = status !== undefined ? isRetryableStatus(status) : false;
    throw new PolymarketApiError({
      message: `CLOB public SDK ${operation} failed${status ? ` with ${status}` : ""}`,
      type:
        status !== undefined ? errorTypeForStatus(status) : "upstream_error",
      status,
      retryable,
      details: {
        operation,
        sdk_message: sdkErrorMessage(error),
        body: sdkErrorBody(error),
      },
      cause: error,
    });
  }
}

function authErrorType(status: number | undefined, error: unknown) {
  const message = sdkErrorMessage(error).toLowerCase();
  if (status === 401 || message.includes("invalid api key") || message.includes("unauthorized")) {
    return "invalid_credentials" as const;
  }
  if (status === 403 || message.includes("geoblock") || message.includes("geoblocked") || message.includes("blocked")) {
    return "geoblocked" as const;
  }
  if (message.includes("maker address not allowed") || message.includes("deposit wallet flow")) {
    return "permission_error" as const;
  }
  if (status === 429 || message.includes("too many requests") || message.includes("rate limit")) {
    return "rate_limited" as const;
  }
  return "api_failure" as const;
}

export async function clobAuthSdkCall<T>(
  operation: string,
  call: (client: ClobClient) => Promise<T>,
  config: PolymarketConfig,
): Promise<T> {
  await defaultRateLimiter.acquire("clobAuth");

  try {
    return await withoutSdkRequestLogging(() =>
      call(createAuthenticatedClobClient(config)),
    );
  } catch (error) {
    if (error instanceof PolymarketApiError) {
      throw error;
    }

    const status = statusFromUnknown(error);
    const sdkMessage = sdkErrorMessage(error);
    const retryable = status !== undefined ? isRetryableStatus(status) : false;
    throw new PolymarketApiError({
      message: `CLOB authenticated SDK ${operation} failed${status ? ` with ${status}` : ""}: ${sdkMessage}`,
      type: authErrorType(status, error),
      status,
      retryable,
      details: {
        operation,
        status,
        sdk_message: sdkMessage,
        body: sdkErrorBody(error),
      },
      cause: error,
    });
  }
}
