import { afterEach, describe, expect, it, vi } from "vitest";
import { type PolymarketConfig } from "polymarket-config";
import {
  createBuilderApiKey,
  getBuilderStatus,
  getBuilderTrades,
} from "./surfaces/clob/builder.js";

const { mockClobAuthSdkCall } = vi.hoisted(() => ({
  mockClobAuthSdkCall: vi.fn(),
}));

vi.mock("./surfaces/clob/sdk.js", () => ({
  clobAuthSdkCall: (...args: unknown[]) => mockClobAuthSdkCall(...args),
}));

const builderCode = "0x1111111111111111111111111111111111111111111111111111111111111111";

const config: PolymarketConfig = {
  gammaBaseUrl: "https://gamma-api.polymarket.com",
  clobBaseUrl: "https://clob.polymarket.com",
  dataBaseUrl: "https://data-api.polymarket.com",
  executionMode: "manual",
  liveTradingEnabled: false,
  liveCancelEnabled: false,
  allowCancelAll: false,
  builderKeyOpsEnabled: false,
  privateKey: "0xabc",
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
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("CLOB builder surface", () => {
  it("returns a redacted builder status snapshot", async () => {
    const status = await getBuilderStatus({
      ...config,
      builderCode,
      hasBuilderCode: true,
      builderApiCredentials: { key: "builder-key", secret: "secret", passphrase: "passphrase" },
      hasBuilderApiCredentials: true,
      depositWalletAddress: "0x0000000000000000000000000000000000000001",
      funderAddress: "0x0000000000000000000000000000000000000001",
      signatureType: 3,
    });

    expect(status).toMatchObject({
      has_builder_code: true,
      builder_code_fingerprint: "0x11111111...11111111",
      has_builder_api_credentials: true,
      signature_type: 3,
      funder_address_present: true,
    });
  });

  it("throws unauthenticated when builder trades are requested without a builder code", async () => {
    await expect(getBuilderTrades({}, config)).rejects.toMatchObject({
      type: "unauthenticated",
      details: { missing: ["POLYMARKET_BUILDER_CODE"] },
    });
  });

  it("passes configured builder_code to getBuilderTrades", async () => {
    const getBuilderTradesSdk = vi.fn(async (params: unknown, nextCursor?: string) => ({
      trades: [],
      next_cursor: nextCursor,
      params,
    }));
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({
        getBuilderTrades: getBuilderTradesSdk,
      })
    );

    await getBuilderTrades(
      { market: "condition-1", next_cursor: "cursor-1" },
      { ...config, builderCode, hasBuilderCode: true },
    );

    expect(getBuilderTradesSdk).toHaveBeenCalledWith(
      expect.objectContaining({ builder_code: builderCode, market: "condition-1" }),
      "cursor-1",
    );
  });

  it("blocks builder key creation unless the env gate is enabled", async () => {
    await expect(createBuilderApiKey(config)).rejects.toMatchObject({ type: "permission_error" });
  });

  it("returns only a fingerprint for a created builder key", async () => {
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({
        createBuilderApiKey: async () => ({
          key: "builder-key-abcdef",
          secret: "secret",
          passphrase: "passphrase",
        }),
      })
    );

    const result = await createBuilderApiKey({ ...config, builderKeyOpsEnabled: true });

    expect(result.key_fingerprint).toBe("builde...cdef");
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(JSON.stringify(result)).not.toContain("passphrase");
  });
});
