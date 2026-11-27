import { existsSync } from "node:fs";
import { dirname, join, parse } from "node:path";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

const envFlagSchema = z
  .preprocess((value) => {
    if (typeof value !== "string") return value;
    const normalized = value.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(normalized)) return true;
    if (["0", "false", "no", "off", ""].includes(normalized)) return false;
    return value;
  }, z.boolean())
  .default(false);

const executionModeSchema = z
  .preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const normalized = value.trim().toLowerCase();
      if (normalized === "") return undefined;
      if (["dry_run", "dry-run", "false", "0", "off", "no"].includes(normalized)) return "disabled";
      if (normalized === "enabled") return "manual";
      return normalized;
    },
    z.enum(["disabled", "manual", "supervised", "autonomous"]).default("disabled"),
  );

const envSchema = z.object({
  BUILDER_KEY_OPS_ENABLED: envFlagSchema,
  LIVE_TRADING_ENABLED: envFlagSchema,
  LIVE_CANCEL_ENABLED: envFlagSchema,
  ALLOW_CANCEL_ALL: envFlagSchema,
  POLYMARKET_API_KEY: z.string().default(""),
  POLYMARKET_API_KEY_NONCE: z.coerce.number().int().nonnegative().optional(),
  POLYMARKET_API_PASSPHRASE: z.string().default(""),
  POLYMARKET_API_SECRET: z.string().default(""),
  POLYMARKET_BUILDER_API_KEY: z.string().default(""),
  POLYMARKET_BUILDER_CODE: z.string().default(""),
  POLYMARKET_BUILDER_PASSPHRASE: z.string().default(""),
  POLYMARKET_BUILDER_SECRET: z.string().default(""),
  POLYMARKET_CHAIN_ID: z.coerce.number().int().positive().default(137),
  POLYMARKET_CLOB_BASE_URL: z.url().default("https://clob.polymarket.com"),
  POLYMARKET_DATA_BASE_URL: z.url().default("https://data-api.polymarket.com"),
  POLYMARKET_DEPOSIT_WALLET_ADDRESS: z.string().default(""),
  POLYMARKET_EXECUTION_MODE: executionModeSchema,
  POLYMARKET_FUNDER_ADDRESS: z.string().default(""),
  POLYMARKET_GAMMA_BASE_URL: z.url().default("https://gamma-api.polymarket.com"),
  POLYMARKET_PRIVATE_KEY: z.string().default(""),
  POLYMARKET_SIGNATURE_TYPE: z.coerce.number().int().min(0).max(3).optional(),
  POLYMARKET_RPC_URL: z.url().default("https://polygon-rpc.com")
});

export type PolymarketApiCredentials = {
  key: string;
  secret: string;
  passphrase: string;
};

export type PolymarketConfig = {
  gammaBaseUrl: string;
  clobBaseUrl: string;
  dataBaseUrl: string;
  executionMode: "disabled" | "manual" | "supervised" | "autonomous";
  liveTradingEnabled: boolean;
  liveCancelEnabled: boolean;
  allowCancelAll: boolean;
  builderKeyOpsEnabled: boolean;
  privateKey: `0x${string}` | "";
  funderAddress: string;
  depositWalletAddress: string;
  chainId: number;
  apiCredentials: PolymarketApiCredentials | undefined;
  builderCode: string;
  builderApiCredentials: PolymarketApiCredentials | undefined;
  signatureType: 0 | 1 | 2 | 3;
  apiKeyNonce: number | undefined;
  rpcUrl: string;
  hasPrivateKey: boolean;
  hasApiCredentials: boolean;
  hasBuilderCode: boolean;
  hasBuilderApiCredentials: boolean;
};

let cachedConfig: PolymarketConfig | undefined;

function findEnvFile(startDir: string): string | undefined {
  let currentDir = startDir;

  while (true) {
    const candidate = join(currentDir, ".env");
    if (existsSync(candidate)) {
      return candidate;
    }

    const parentDir = dirname(currentDir);
    if (parentDir === currentDir || currentDir === parse(currentDir).root) {
      return undefined;
    }

    currentDir = parentDir;
  }
}

function normalizePrivateKey(privateKey: string): `0x${string}` | "" {
  const trimmed = privateKey.trim();
  if (!trimmed) {
    return "";
  }

  return (trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`) as `0x${string}`;
}

function normalizeApiCredentials(env: z.infer<typeof envSchema>): PolymarketApiCredentials | undefined {
  const key = env.POLYMARKET_API_KEY.trim();
  const secret = env.POLYMARKET_API_SECRET.trim();
  const passphrase = env.POLYMARKET_API_PASSPHRASE.trim();

  if (!key && !secret && !passphrase) {
    return undefined;
  }

  return { key, secret, passphrase };
}

function normalizeBuilderApiCredentials(env: z.infer<typeof envSchema>): PolymarketApiCredentials | undefined {
  const key = env.POLYMARKET_BUILDER_API_KEY.trim();
  const secret = env.POLYMARKET_BUILDER_SECRET.trim();
  const passphrase = env.POLYMARKET_BUILDER_PASSPHRASE.trim();

  if (!key && !secret && !passphrase) {
    return undefined;
  }

  return { key, secret, passphrase };
}

function normalizeBuilderCode(builderCode: string): string {
  const trimmed = builderCode.trim();
  if (!trimmed) {
    return "";
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    throw new Error(
      "POLYMARKET_BUILDER_CODE must be a bytes32 hex value from https://polymarket.com/settings?tab=builder.",
    );
  }
  return trimmed;
}

export function getConfig(): PolymarketConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const envFile = findEnvFile(process.cwd());
  if (envFile) {
    loadDotenv({ path: envFile, quiet: true });
  } else {
    loadDotenv({ quiet: true });
  }

  const env = envSchema.parse(process.env);
  const privateKey = normalizePrivateKey(env.POLYMARKET_PRIVATE_KEY);
  const apiCredentials = normalizeApiCredentials(env);
  const builderCode = normalizeBuilderCode(env.POLYMARKET_BUILDER_CODE);
  const builderApiCredentials = normalizeBuilderApiCredentials(env);
  const depositWalletAddress = env.POLYMARKET_DEPOSIT_WALLET_ADDRESS.trim();
  const funderAddress = depositWalletAddress || env.POLYMARKET_FUNDER_ADDRESS.trim();
  const signatureType = (depositWalletAddress ? 3 : (env.POLYMARKET_SIGNATURE_TYPE ?? 0)) as 0 | 1 | 2 | 3;

  cachedConfig = {
    gammaBaseUrl: env.POLYMARKET_GAMMA_BASE_URL,
    clobBaseUrl: env.POLYMARKET_CLOB_BASE_URL,
    dataBaseUrl: env.POLYMARKET_DATA_BASE_URL,
    executionMode: env.POLYMARKET_EXECUTION_MODE,
    liveTradingEnabled: env.LIVE_TRADING_ENABLED,
    liveCancelEnabled: env.LIVE_CANCEL_ENABLED,
    allowCancelAll: env.ALLOW_CANCEL_ALL,
    builderKeyOpsEnabled: env.BUILDER_KEY_OPS_ENABLED,
    privateKey,
    funderAddress,
    depositWalletAddress,
    chainId: env.POLYMARKET_CHAIN_ID,
    apiCredentials,
    builderCode,
    builderApiCredentials,
    signatureType,
    apiKeyNonce: env.POLYMARKET_API_KEY_NONCE,
    rpcUrl: env.POLYMARKET_RPC_URL,
    hasPrivateKey: privateKey.length > 0,
    hasApiCredentials:
      apiCredentials !== undefined &&
      apiCredentials.key.length > 0 &&
      apiCredentials.secret.length > 0 &&
      apiCredentials.passphrase.length > 0,
    hasBuilderCode: builderCode.length > 0,
    hasBuilderApiCredentials:
      builderApiCredentials !== undefined &&
      builderApiCredentials.key.length > 0 &&
      builderApiCredentials.secret.length > 0 &&
      builderApiCredentials.passphrase.length > 0
  };

  return cachedConfig;
}

export function resetConfigCacheForTests(): void {
  cachedConfig = undefined;
}
