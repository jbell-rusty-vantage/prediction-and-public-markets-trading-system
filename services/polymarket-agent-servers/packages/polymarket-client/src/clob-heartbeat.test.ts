import { afterEach, describe, expect, it, vi } from "vitest";
import { type PolymarketConfig } from "polymarket-config";
import { PolymarketApiError } from "./core/errors.js";
import { sendHeartbeat } from "./surfaces/clob/account.js";

const mocks = vi.hoisted(() => ({
  clobAuthSdkCall: vi.fn(),
}));

vi.mock("./surfaces/clob/sdk.js", () => ({
  clobAuthSdkCall: (...args: unknown[]) => mocks.clobAuthSdkCall(...args),
  createL1ClobClient: vi.fn(),
  withoutSdkRequestLogging: vi.fn((operation: () => Promise<unknown>) => operation()),
}));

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

describe("CLOB heartbeat", () => {
  it("returns rotated heartbeat ids from documented 400 response bodies", async () => {
    mocks.clobAuthSdkCall.mockRejectedValue(
      new PolymarketApiError({
        message: "CLOB authenticated SDK postHeartbeat failed with 400",
        type: "api_failure",
        status: 400,
        retryable: false,
        details: {
          body: {
            heartbeat_id: "rotated-heartbeat-id",
            error_msg: "heartbeat expired",
          },
        },
      }),
    );

    const result = await sendHeartbeat({ heartbeat_id: "expired-heartbeat-id" }, config);

    expect(result.heartbeat_id).toBe("rotated-heartbeat-id");
    expect(result.error_msg).toBe("heartbeat expired");
    expect(result.rotated).toBe(true);
  });
});
