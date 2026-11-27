import { afterEach, describe, expect, it, vi } from "vitest";
import { type PolymarketConfig } from "polymarket-config";
import { createAuthenticatedClobClient } from "./surfaces/clob/sdk.js";

const mocks = vi.hoisted(() => ({
  ClobClient: vi.fn(function ClobClient(this: { options?: unknown }, options: unknown) {
    this.options = options;
  }),
}));

vi.mock("@polymarket/clob-client-v2-canary", () => ({
  ClobClient: mocks.ClobClient,
  SignatureTypeV2: { POLY_1271: 3 },
}));

const privateKey = `0x${"1".repeat(64)}` as `0x${string}`;

function config(overrides: Partial<PolymarketConfig> = {}): PolymarketConfig {
  return {
    gammaBaseUrl: "https://gamma-api.polymarket.com",
    clobBaseUrl: "https://clob.polymarket.com",
    dataBaseUrl: "https://data-api.polymarket.com",
    executionMode: "manual",
    liveTradingEnabled: false,
    liveCancelEnabled: false,
    allowCancelAll: false,
    builderKeyOpsEnabled: false,
    privateKey,
    funderAddress: "",
    depositWalletAddress: "",
    chainId: 137,
    apiCredentials: { key: "key", secret: "secret", passphrase: "passphrase" },
    builderCode: "",
    builderApiCredentials: undefined,
    signatureType: 0,
    apiKeyNonce: undefined,
    rpcUrl: "https://polygon-rpc.com",
    hasPrivateKey: true,
    hasApiCredentials: true,
    hasBuilderCode: false,
    hasBuilderApiCredentials: false,
    ...overrides,
  };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("authenticated CLOB builder config", () => {
  it("passes builderConfig to ClobClient when POLYMARKET_BUILDER_CODE is set", () => {
    const builderCode = "0x1111111111111111111111111111111111111111111111111111111111111111";

    createAuthenticatedClobClient(config({ builderCode, hasBuilderCode: true }));

    expect(mocks.ClobClient).toHaveBeenCalledWith(
      expect.objectContaining({
        builderConfig: { builderCode },
      }),
    );
  });

  it("omits builderConfig when POLYMARKET_BUILDER_CODE is empty", () => {
    createAuthenticatedClobClient(config());

    expect(mocks.ClobClient).toHaveBeenCalledWith(
      expect.objectContaining({
        builderConfig: undefined,
      }),
    );
  });

  it("preserves deposit-wallet signature type while passing builderConfig", () => {
    const builderCode = "0x2222222222222222222222222222222222222222222222222222222222222222";
    const depositWalletAddress = "0x0000000000000000000000000000000000000001";

    createAuthenticatedClobClient(
      config({
        builderCode,
        hasBuilderCode: true,
        depositWalletAddress,
        funderAddress: depositWalletAddress,
        signatureType: 3,
      }),
    );

    expect(mocks.ClobClient).toHaveBeenCalledWith(
      expect.objectContaining({
        builderConfig: { builderCode },
        funderAddress: depositWalletAddress,
        signatureType: 3,
      }),
    );
  });
});
