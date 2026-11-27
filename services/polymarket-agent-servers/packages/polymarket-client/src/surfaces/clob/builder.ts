import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  builderTradesPageSchema,
  getBuilderTradesInputSchema,
  type BuilderApiKeyCreateResult,
  type BuilderApiKeyRevokeResult,
  type BuilderApiKeysResult,
  type BuilderFeeRates,
  type BuilderStatus,
  type BuilderTradesPage,
  type GetBuilderTradesInput,
} from "polymarket-schemas";
import { PolymarketApiError } from "../../core/errors.js";
import { getRecord } from "../../core/json.js";
import { keyFingerprint } from "../../normalizers/clob-auth.js";
import { observedAt } from "../../normalizers/clob-market-data.js";
import { clobAuthSdkCall } from "./sdk.js";

function builderCodeFingerprint(config: PolymarketConfig): string | undefined {
  return config.hasBuilderCode
    ? `${config.builderCode.slice(0, 10)}...${config.builderCode.slice(-8)}`
    : undefined;
}

function requireBuilderCode(config: PolymarketConfig): void {
  if (!config.hasBuilderCode) {
    throw new PolymarketApiError({
      message: "POLYMARKET_BUILDER_CODE is required for builder attribution reads.",
      type: "unauthenticated",
      retryable: false,
      details: { missing: ["POLYMARKET_BUILDER_CODE"] },
    });
  }
}

function requireBuilderKeyOps(config: PolymarketConfig): void {
  if (!config.builderKeyOpsEnabled) {
    throw new PolymarketApiError({
      message: "Builder API key operations are disabled unless BUILDER_KEY_OPS_ENABLED=true.",
      type: "permission_error",
      retryable: false,
      details: { builderKeyOpsEnabled: config.builderKeyOpsEnabled },
    });
  }
}

export async function getBuilderTrades(
  input: GetBuilderTradesInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<BuilderTradesPage> {
  requireBuilderCode(config);
  const parsed = getBuilderTradesInputSchema.parse(input);
  const rawTrades = await clobAuthSdkCall(
    "getBuilderTrades",
    (client) =>
      client.getBuilderTrades(
        {
          builder_code: config.builderCode,
          market: parsed.market,
          asset_id: parsed.asset_id,
          before: parsed.before,
          after: parsed.after,
        },
        parsed.next_cursor,
      ),
    config,
  );
  return builderTradesPageSchema.parse({
    ...getRecord(rawTrades),
    observed_at: observedAt(),
  });
}

export async function getBuilderFeeRates(_config: PolymarketConfig = getConfig()): Promise<BuilderFeeRates> {
  return {};
}

export async function getBuilderStatus(config: PolymarketConfig = getConfig()): Promise<BuilderStatus> {
  return {
    has_builder_code: config.hasBuilderCode,
    builder_code_fingerprint: builderCodeFingerprint(config),
    has_builder_api_credentials: config.hasBuilderApiCredentials,
    signature_type: config.signatureType,
    funder_address_present: config.funderAddress.length > 0,
    observed_at: observedAt(),
  };
}

export async function createBuilderApiKey(
  config: PolymarketConfig = getConfig(),
): Promise<BuilderApiKeyCreateResult> {
  requireBuilderKeyOps(config);
  const raw = await clobAuthSdkCall(
    "createBuilderApiKey",
    (client) => client.createBuilderApiKey(),
    config,
  );
  const record = getRecord(raw);
  const key = typeof record.key === "string" ? record.key : "";
  return {
    key_fingerprint: keyFingerprint(key),
    observed_at: observedAt(),
  };
}

export async function getBuilderApiKeys(
  config: PolymarketConfig = getConfig(),
): Promise<BuilderApiKeysResult> {
  requireBuilderKeyOps(config);
  const raw = await clobAuthSdkCall(
    "getBuilderApiKeys",
    (client) => client.getBuilderApiKeys(),
    config,
  );
  const keys = Array.isArray(raw) ? raw : [];
  return {
    keys: keys.map((item) => {
      const record = getRecord(item);
      return {
        key_fingerprint: keyFingerprint(typeof record.key === "string" ? record.key : ""),
        createdAt: typeof record.createdAt === "string" ? record.createdAt : undefined,
        revokedAt: typeof record.revokedAt === "string" ? record.revokedAt : undefined,
      };
    }),
    observed_at: observedAt(),
  };
}

export async function revokeBuilderApiKey(
  config: PolymarketConfig = getConfig(),
): Promise<BuilderApiKeyRevokeResult> {
  requireBuilderKeyOps(config);
  await clobAuthSdkCall(
    "revokeBuilderApiKey",
    (client) => client.revokeBuilderApiKey(),
    config,
  );
  return {
    revoked: true,
    observed_at: observedAt(),
  };
}
