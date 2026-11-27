import { type BalanceAllowanceParams, type TradeParams } from "@polymarket/clob-client-v2-canary";
import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  balanceAllowanceInputSchema,
  deriveApiCredentialsInputSchema,
  getAuthenticatedTradesInputSchema,
  getSingleOrderInputSchema,
  getUserOrdersInputSchema,
  sendHeartbeatInputSchema,
  validateAuthInputSchema,
  type BalanceAllowance,
  type ClobAuthStatus,
  type ClobOrder,
  type ClobTradesPage,
  type DeriveApiCredentialsInput,
  type DerivedApiCredentialsStatus,
  type GetAuthenticatedTradesInput,
  type GetSingleOrderInput,
  type GetUserOrdersInput,
  type HeartbeatResponse,
  type ParsedBalanceAllowanceInput,
  type SendHeartbeatInput,
} from "polymarket-schemas";
import { fetchJson } from "../../core/fetch-json.js";
import { PolymarketApiError } from "../../core/errors.js";
import { getRecord } from "../../core/json.js";
import { defaultRateLimiter } from "../../core/rate-limiter.js";
import {
  keyFingerprint,
  normalizeBalanceAllowance,
  normalizeClobOrder,
  normalizeHeartbeat,
  normalizeOrders,
  normalizeTradesPage,
} from "../../normalizers/clob-auth.js";
import { observedAt } from "../../normalizers/clob-market-data.js";
import {
  clobAuthSdkCall,
  createL1ClobClient,
  withoutSdkRequestLogging,
} from "./sdk.js";

type RawApiCreds = {
  key?: unknown;
  apiKey?: unknown;
  secret?: unknown;
  passphrase?: unknown;
};

type SafeGeoblock = {
  blocked: boolean;
  country?: string;
  region?: string;
};

const credentialEnvVars = [
  "POLYMARKET_API_KEY",
  "POLYMARKET_API_SECRET",
  "POLYMARKET_API_PASSPHRASE",
  "POLYMARKET_SIGNATURE_TYPE",
  "POLYMARKET_FUNDER_ADDRESS",
  "POLYMARKET_DEPOSIT_WALLET_ADDRESS",
];

function missingAuthEnv(config: PolymarketConfig): string[] {
  const missing: string[] = [];
  if (!config.privateKey) missing.push("POLYMARKET_PRIVATE_KEY");
  if (!config.apiCredentials?.key) missing.push("POLYMARKET_API_KEY");
  if (!config.apiCredentials?.secret) missing.push("POLYMARKET_API_SECRET");
  if (!config.apiCredentials?.passphrase) missing.push("POLYMARKET_API_PASSPHRASE");
  return missing;
}

function baseAuthStatus(config: PolymarketConfig): Pick<
  ClobAuthStatus,
  "has_private_key" | "has_api_credentials" | "has_builder_code" | "builder_code_fingerprint" | "signature_type" | "observed_at"
> {
  return {
    has_private_key: config.hasPrivateKey,
    has_api_credentials: config.hasApiCredentials,
    has_builder_code: config.hasBuilderCode,
    builder_code_fingerprint: config.hasBuilderCode
      ? `${config.builderCode.slice(0, 8)}...${config.builderCode.slice(-8)}`
      : undefined,
    signature_type: config.signatureType,
    observed_at: observedAt(),
  };
}

function statusFromError(error: unknown, config: PolymarketConfig): ClobAuthStatus {
  if (error instanceof PolymarketApiError) {
    if (error.type === "rate_limited") {
      return {
        ok: false,
        status: "rate_limited",
        message: error.message,
        ...baseAuthStatus(config),
      };
    }
    if (error.type === "geoblocked") {
      return {
        ok: false,
        status: "geoblocked",
        message: error.message,
        ...baseAuthStatus(config),
      };
    }
    if (error.type === "invalid_credentials" || error.type === "auth_error") {
      return {
        ok: false,
        status: "invalid_credentials",
        message: error.message,
        ...baseAuthStatus(config),
      };
    }
  }

  return {
    ok: false,
    status: "api_failure",
    message: error instanceof Error ? error.message : String(error),
    ...baseAuthStatus(config),
  };
}

function normalizeRawCreds(rawCreds: RawApiCreds): { key: string; secret: string; passphrase: string } {
  const key = typeof rawCreds.key === "string" ? rawCreds.key : rawCreds.apiKey;
  const { secret, passphrase } = rawCreds;

  if (
    typeof key !== "string" ||
    typeof secret !== "string" ||
    typeof passphrase !== "string"
  ) {
    throw new PolymarketApiError({
      message: "Polymarket returned API credentials in an unexpected shape.",
      type: "api_failure",
      retryable: true,
      details: { responseKeys: Object.keys(rawCreds) },
    });
  }

  return { key, secret, passphrase };
}

function heartbeatRotationFromError(error: unknown): HeartbeatResponse | undefined {
  if (!(error instanceof PolymarketApiError)) {
    return undefined;
  }

  const rawBody = error.details.body ?? error.body;
  const body = getRecord(
    typeof rawBody === "string"
      ? (() => {
          try {
            return JSON.parse(rawBody) as unknown;
          } catch {
            return undefined;
          }
        })()
      : rawBody,
  );
  const heartbeatId =
    typeof body.heartbeat_id === "string"
      ? body.heartbeat_id
      : typeof body.heartbeatId === "string"
        ? body.heartbeatId
        : undefined;
  if (!heartbeatId) {
    return undefined;
  }

  return normalizeHeartbeat({
    rotated: true,
    heartbeat_id: heartbeatId,
    error_msg:
      typeof body.error_msg === "string"
        ? body.error_msg
        : typeof body.errorMsg === "string"
          ? body.errorMsg
          : error.message,
  });
}

async function checkGeoblock(): Promise<SafeGeoblock | undefined> {
  try {
    const raw = await fetchJson<unknown>("https://polymarket.com/api/geoblock", {
      retries: 0,
      rateLimitGroup: "clobAuth",
    });
    const record = getRecord(raw);
    return {
      blocked: record.blocked === true,
      country: typeof record.country === "string" ? record.country : undefined,
      region: typeof record.region === "string" ? record.region : undefined,
    };
  } catch {
    return undefined;
  }
}

export async function validateAuth(
  input: Record<string, never> = {},
  config: PolymarketConfig = getConfig(),
): Promise<ClobAuthStatus> {
  validateAuthInputSchema.parse(input);

  const missing = missingAuthEnv(config);
  if (missing.length > 0) {
    return {
      ok: false,
      status: "unauthenticated",
      skipped: true,
      message: `Missing authenticated CLOB env vars: ${missing.join(", ")}`,
      credential_source: "missing",
      ...baseAuthStatus(config),
    };
  }

  const geoblock = await checkGeoblock();
  if (geoblock?.blocked) {
    return {
      ok: false,
      status: "geoblocked",
      message: "Polymarket geoblock endpoint reports this server location is blocked.",
      credential_source: "env",
      geoblock,
      ...baseAuthStatus(config),
    };
  }

  try {
    const [closedOnly] = await Promise.all([
      clobAuthSdkCall<unknown>(
        "getClosedOnlyMode",
        (client) => client.getClosedOnlyMode(),
        config,
      ),
      clobAuthSdkCall<unknown[]>(
        "getOpenOrders",
        (client) => client.getOpenOrders(undefined, true),
        config,
      ),
    ]);
    const rawClosedOnly = getRecord(closedOnly);

    return {
      ok: true,
      status: "ok",
      message: "Authenticated CLOB read checks passed.",
      credential_source: "env",
      closed_only: rawClosedOnly.closed_only === true,
      geoblock,
      ...baseAuthStatus(config),
    };
  } catch (error) {
    return {
      ...statusFromError(error, config),
      credential_source: "env",
      geoblock,
    };
  }
}

export async function deriveApiCredentials(
  input: DeriveApiCredentialsInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<DerivedApiCredentialsStatus> {
  const parsed = deriveApiCredentialsInputSchema.parse(input);
  const nonce = parsed.nonce ?? config.apiKeyNonce;

  await defaultRateLimiter.acquire("clobAuth");
  const rawCreds = await withoutSdkRequestLogging(() =>
    createL1ClobClient(config).deriveApiKey(nonce),
  );
  const creds = normalizeRawCreds(rawCreds as RawApiCreds);

  return {
    derived: true,
    credential_source: "derived",
    key_fingerprint: keyFingerprint(creds.key),
    has_secret: creds.secret.length > 0,
    has_passphrase: creds.passphrase.length > 0,
    env_vars: credentialEnvVars,
    message:
      "Credentials were derived successfully. Secret values are intentionally not returned by this MCP tool; configure them as environment variables and restart the MCP server.",
    observed_at: observedAt(),
  };
}

export async function getUserOrders(
  input: GetUserOrdersInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<ClobOrder[]> {
  const parsed = getUserOrdersInputSchema.parse(input);
  const rawOrders = await clobAuthSdkCall<unknown[]>(
    "getOpenOrders",
    (client) =>
      client.getOpenOrders(
        {
          id: parsed.id,
          market: parsed.market,
          asset_id: parsed.asset_id,
        },
        parsed.first_page_only,
        parsed.next_cursor,
      ),
    config,
  );
  return normalizeOrders(rawOrders);
}

export async function getSingleOrder(
  input: GetSingleOrderInput,
  config: PolymarketConfig = getConfig(),
): Promise<ClobOrder> {
  const parsed = getSingleOrderInputSchema.parse(input);
  const rawOrder = await clobAuthSdkCall<unknown>(
    "getOrder",
    (client) => client.getOrder(parsed.order_id),
    config,
  );
  return normalizeClobOrder(rawOrder);
}

export async function getTrades(
  input: GetAuthenticatedTradesInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<ClobTradesPage> {
  const parsed = getAuthenticatedTradesInputSchema.parse(input);
  const rawTrades = await clobAuthSdkCall<unknown>(
    "getTradesPaginated",
    (client) => client.getTradesPaginated(parsed as TradeParams, parsed.next_cursor),
    config,
  );
  return normalizeTradesPage(rawTrades);
}

export async function sendHeartbeat(
  input: SendHeartbeatInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<HeartbeatResponse> {
  const parsed = sendHeartbeatInputSchema.parse(input);
  let rawHeartbeat: unknown;
  try {
    rawHeartbeat = await clobAuthSdkCall<unknown>(
      "postHeartbeat",
      (client) => client.postHeartbeat(parsed.heartbeat_id),
      config,
    );
  } catch (error) {
    const rotatedHeartbeat = heartbeatRotationFromError(error);
    if (rotatedHeartbeat) {
      return rotatedHeartbeat;
    }
    throw error;
  }
  return normalizeHeartbeat(rawHeartbeat);
}

async function getBalanceAllowance(
  input: ParsedBalanceAllowanceInput,
  config: PolymarketConfig,
): Promise<BalanceAllowance> {
  const raw = await clobAuthSdkCall<unknown>(
    "getBalanceAllowance",
    (client) =>
      client.getBalanceAllowance({
        asset_type: input.asset_type,
        token_id: input.token_id,
      } as BalanceAllowanceParams),
    config,
  );
  return normalizeBalanceAllowance(input.asset_type, input.token_id, raw);
}

export async function getBalance(
  input: ParsedBalanceAllowanceInput = { asset_type: "COLLATERAL" },
  config: PolymarketConfig = getConfig(),
): Promise<BalanceAllowance> {
  const parsed = balanceAllowanceInputSchema.parse(input);
  return getBalanceAllowance(parsed, config);
}

export async function getAllowances(
  input: ParsedBalanceAllowanceInput = { asset_type: "COLLATERAL" },
  config: PolymarketConfig = getConfig(),
): Promise<BalanceAllowance> {
  const parsed = balanceAllowanceInputSchema.parse(input);
  return getBalanceAllowance(parsed, config);
}
