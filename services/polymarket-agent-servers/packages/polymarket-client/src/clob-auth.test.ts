import { afterEach, describe, expect, it } from "vitest";
import { getConfig, resetConfigCacheForTests } from "polymarket-config";
import {
  normalizeBalanceAllowance,
  normalizeClobOrder,
  normalizeTradesPage,
} from "./normalizers/clob-auth.js";
import { validateAuth } from "./surfaces/clob/account.js";

const envKeys = [
  "POLYMARKET_GAMMA_BASE_URL",
  "POLYMARKET_CLOB_BASE_URL",
  "POLYMARKET_DATA_BASE_URL",
  "POLYMARKET_EXECUTION_MODE",
  "LIVE_TRADING_ENABLED",
  "LIVE_CANCEL_ENABLED",
  "ALLOW_CANCEL_ALL",
  "BUILDER_KEY_OPS_ENABLED",
  "POLYMARKET_PRIVATE_KEY",
  "POLYMARKET_FUNDER_ADDRESS",
  "POLYMARKET_DEPOSIT_WALLET_ADDRESS",
  "POLYMARKET_CHAIN_ID",
  "POLYMARKET_API_KEY",
  "POLYMARKET_API_SECRET",
  "POLYMARKET_API_PASSPHRASE",
  "POLYMARKET_BUILDER_CODE",
  "POLYMARKET_BUILDER_API_KEY",
  "POLYMARKET_BUILDER_SECRET",
  "POLYMARKET_BUILDER_PASSPHRASE",
  "POLYMARKET_SIGNATURE_TYPE",
  "POLYMARKET_API_KEY_NONCE",
  "POLYMARKET_RPC_URL",
] as const;

const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]]),
) as Record<(typeof envKeys)[number], string | undefined>;

function restoreEnv(): void {
  for (const key of envKeys) {
    const value = originalEnv[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  resetConfigCacheForTests();
}

afterEach(restoreEnv);

describe("authenticated CLOB config", () => {
  it("parses L2 credential env without exposing secret-derived readiness as strings", () => {
    process.env.POLYMARKET_GAMMA_BASE_URL = "https://gamma-api.polymarket.com";
    process.env.POLYMARKET_CLOB_BASE_URL = "https://clob.polymarket.com";
    process.env.POLYMARKET_DATA_BASE_URL = "https://data-api.polymarket.com";
    process.env.POLYMARKET_EXECUTION_MODE = "disabled";
    process.env.BUILDER_KEY_OPS_ENABLED = "true";
    process.env.POLYMARKET_PRIVATE_KEY = "abc123";
    process.env.POLYMARKET_FUNDER_ADDRESS = "";
    process.env.POLYMARKET_DEPOSIT_WALLET_ADDRESS = "";
    process.env.POLYMARKET_CHAIN_ID = "137";
    process.env.POLYMARKET_API_KEY = "api-key";
    process.env.POLYMARKET_API_SECRET = "api-secret";
    process.env.POLYMARKET_API_PASSPHRASE = "api-passphrase";
    process.env.POLYMARKET_BUILDER_CODE = "0x1111111111111111111111111111111111111111111111111111111111111111";
    process.env.POLYMARKET_BUILDER_API_KEY = "builder-api-key";
    process.env.POLYMARKET_BUILDER_SECRET = "builder-api-secret";
    process.env.POLYMARKET_BUILDER_PASSPHRASE = "builder-api-passphrase";
    process.env.POLYMARKET_SIGNATURE_TYPE = "2";
    process.env.POLYMARKET_API_KEY_NONCE = "7";
    process.env.POLYMARKET_RPC_URL = "https://polygon-rpc.com";
    resetConfigCacheForTests();

    const config = getConfig();

    expect(config.privateKey).toBe("0xabc123");
    expect(config.apiCredentials).toEqual({
      key: "api-key",
      secret: "api-secret",
      passphrase: "api-passphrase",
    });
    expect(config.builderCode).toBe("0x1111111111111111111111111111111111111111111111111111111111111111");
    expect(config.builderApiCredentials).toEqual({
      key: "builder-api-key",
      secret: "builder-api-secret",
      passphrase: "builder-api-passphrase",
    });
    expect(config.hasPrivateKey).toBe(true);
    expect(config.hasApiCredentials).toBe(true);
    expect(config.hasBuilderCode).toBe(true);
    expect(config.hasBuilderApiCredentials).toBe(true);
    expect(config.builderKeyOpsEnabled).toBe(true);
    expect(config.signatureType).toBe(2);
    expect(config.apiKeyNonce).toBe(7);
  });

  it("defaults deposit-wallet configs to POLY_1271 signature type", () => {
    process.env.POLYMARKET_GAMMA_BASE_URL = "https://gamma-api.polymarket.com";
    process.env.POLYMARKET_CLOB_BASE_URL = "https://clob.polymarket.com";
    process.env.POLYMARKET_DATA_BASE_URL = "https://data-api.polymarket.com";
    process.env.POLYMARKET_PRIVATE_KEY = "abc123";
    process.env.POLYMARKET_FUNDER_ADDRESS = "";
    process.env.POLYMARKET_DEPOSIT_WALLET_ADDRESS = "0x0000000000000000000000000000000000000001";
    process.env.POLYMARKET_CHAIN_ID = "137";
    process.env.POLYMARKET_API_KEY = "api-key";
    process.env.POLYMARKET_API_SECRET = "api-secret";
    process.env.POLYMARKET_API_PASSPHRASE = "api-passphrase";
    delete process.env.POLYMARKET_SIGNATURE_TYPE;
    process.env.POLYMARKET_RPC_URL = "https://polygon-rpc.com";
    resetConfigCacheForTests();

    const config = getConfig();

    expect(config.funderAddress).toBe("0x0000000000000000000000000000000000000001");
    expect(config.depositWalletAddress).toBe("0x0000000000000000000000000000000000000001");
    expect(config.signatureType).toBe(3);
  });

  it("still forces signatureType=3 when deposit wallet is set with a builder code", () => {
    process.env.POLYMARKET_PRIVATE_KEY = "abc123";
    process.env.POLYMARKET_DEPOSIT_WALLET_ADDRESS = "0x0000000000000000000000000000000000000001";
    process.env.POLYMARKET_BUILDER_CODE = "0x2222222222222222222222222222222222222222222222222222222222222222";
    process.env.POLYMARKET_API_KEY = "api-key";
    process.env.POLYMARKET_API_SECRET = "api-secret";
    process.env.POLYMARKET_API_PASSPHRASE = "api-passphrase";
    delete process.env.POLYMARKET_SIGNATURE_TYPE;
    resetConfigCacheForTests();

    const config = getConfig();

    expect(config.signatureType).toBe(3);
    expect(config.hasBuilderCode).toBe(true);
  });

  it("rejects malformed POLYMARKET_BUILDER_CODE", () => {
    process.env.POLYMARKET_BUILDER_CODE = "not-bytes32";
    resetConfigCacheForTests();

    expect(() => getConfig()).toThrow(/POLYMARKET_BUILDER_CODE/);
  });

  it("maps dry-run execution env aliases to disabled fail-closed mode", () => {
    process.env.POLYMARKET_EXECUTION_MODE = "dry_run";
    process.env.LIVE_TRADING_ENABLED = "false";
    process.env.LIVE_CANCEL_ENABLED = "false";
    process.env.ALLOW_CANCEL_ALL = "false";
    resetConfigCacheForTests();

    const config = getConfig();

    expect(config.executionMode).toBe("disabled");
    expect(config.liveTradingEnabled).toBe(false);
    expect(config.liveCancelEnabled).toBe(false);
    expect(config.allowCancelAll).toBe(false);
  });
});

describe("authenticated CLOB graceful skip", () => {
  it("reports unauthenticated when env credentials are absent", async () => {
    const result = await validateAuth(
      {},
      {
        gammaBaseUrl: "https://gamma-api.polymarket.com",
        clobBaseUrl: "https://clob.polymarket.com",
        dataBaseUrl: "https://data-api.polymarket.com",
        executionMode: "disabled",
        liveTradingEnabled: false,
        liveCancelEnabled: false,
        allowCancelAll: false,
        builderKeyOpsEnabled: false,
        privateKey: "",
        funderAddress: "",
        depositWalletAddress: "",
        chainId: 137,
        apiCredentials: undefined,
        builderCode: "",
        builderApiCredentials: undefined,
        signatureType: 0,
        apiKeyNonce: undefined,
        rpcUrl: "https://polygon-rpc.com",
        hasPrivateKey: false,
        hasApiCredentials: false,
        hasBuilderCode: false,
        hasBuilderApiCredentials: false,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(true);
    expect(result.status).toBe("unauthenticated");
    expect(result.message).toContain("POLYMARKET_PRIVATE_KEY");
  });
});

describe("authenticated CLOB normalizers", () => {
  it("normalizes order, trade page, and balance/allowance payloads", () => {
    const order = normalizeClobOrder({
      id: "order-1",
      asset_id: "token-1",
      associate_trades: ["trade-1"],
      created_at: 123,
    });
    const trades = normalizeTradesPage({
      data: [{ id: "trade-1", asset_id: "token-1", side: "BUY" }],
      next_cursor: "MTAw",
      limit: 100,
      count: 1,
    });
    const balance = normalizeBalanceAllowance("COLLATERAL", undefined, {
      balance: "100",
      allowances: { "0x0000000000000000000000000000000000000001": "50" },
    });

    expect(order.id).toBe("order-1");
    expect(order.asset_id).toBe("token-1");
    expect(trades.trades).toHaveLength(1);
    expect(trades.next_cursor).toBe("MTAw");
    expect(balance.balance).toBe("100");
    expect(balance.allowances["0x0000000000000000000000000000000000000001"]).toBe("50");
  });
});
