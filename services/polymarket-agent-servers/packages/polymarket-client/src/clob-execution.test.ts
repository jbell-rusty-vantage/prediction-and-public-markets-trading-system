import { afterEach, describe, expect, it, vi } from "vitest";
import { resetConfigCacheForTests, type PolymarketConfig } from "polymarket-config";
import {
  buildCancelPreview,
  areOrdersScoring,
  calculateMarketPrice,
  createOrderPreview,
  estimateLimitFill,
  estimateMarketFill,
  postSignedOrder,
  signOrder,
  submitBatchOrdersAfterApprovalCore,
  submitOrderAfterApprovalCore,
  validateOrderIntent,
} from "./surfaces/clob/execution.js";

const { mockClobSdkCall, mockClobAuthSdkCall } = vi.hoisted(() => ({
  mockClobSdkCall: vi.fn(),
  mockClobAuthSdkCall: vi.fn(),
}));

vi.mock("./surfaces/clob/sdk.js", () => ({
  clobSdkCall: (...args: unknown[]) => mockClobSdkCall(...args),
  clobAuthSdkCall: (...args: unknown[]) => mockClobAuthSdkCall(...args),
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

const book = {
  market: "condition-1",
  asset_id: "token-1",
  timestamp: "1",
  bids: [
    { price: "0.45", size: "10" },
    { price: "0.44", size: "10" },
  ],
  asks: [
    { price: "0.50", size: "5" },
    { price: "0.55", size: "10" },
  ],
  min_order_size: "1",
  tick_size: "0.01",
  neg_risk: false,
  hash: "book-hash",
  last_trade_price: "0.49",
};

function orderIntent(overrides: Record<string, unknown> = {}) {
  return {
    intent: {
      market_id: "condition-1",
      token_id: "token-1",
      side: "BUY",
      order_kind: "LIMIT",
      order_type: "GTC",
      price: 0.55,
      size: 10,
      execution_mode: "dry_run",
      ...overrides,
    },
  };
}

afterEach(() => {
  vi.clearAllMocks();
  resetConfigCacheForTests();
});

describe("CLOB execution validation and dry run", () => {
  it("fails closed for malformed execution modes", async () => {
    const result = await validateOrderIntent(orderIntent({ execution_mode: "paper" }), config);

    expect(result.submitted).toBe(false);
    expect(result.validation_result.ok).toBe(false);
    expect(result.approval_status).toBe("not_required");
  });

  it("validates limit order price precision against tick size", async () => {
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });

    const result = await validateOrderIntent(orderIntent({ price: 0.555 }), config);

    expect(result.validation_result.ok).toBe(false);
    expect(result.validation_result.errors[0]?.message).toContain("tick size");
  });

  it("estimates limit fills from the current book without live execution", async () => {
    mockClobSdkCall.mockResolvedValue(book);

    const fill = await estimateLimitFill(
      { token_id: "token-1", side: "BUY", price: 0.55, size: 10 },
      config,
    );

    expect(fill.immediate_fill_size).toBe(10);
    expect(fill.average_execution_price).toBeCloseTo(0.525);
    expect(fill.worst_execution_price).toBe(0.55);
    expect(fill.crosses_spread).toBe(true);
  });

  it("estimates market fills only through the worst-price guard", async () => {
    mockClobSdkCall.mockResolvedValue(book);

    const fill = await estimateMarketFill(
      { token_id: "token-1", side: "BUY", price: 0.50, amount: 8, order_type: "FOK" },
      config,
    );

    expect(fill.immediate_fill_size).toBe(5);
    expect(fill.total_cost).toBe(2.5);
    expect(fill.unfilled_amount).toBe(5.5);
    expect(fill.worst_execution_price).toBe(0.5);
  });

  it("creates an order preview with a stable preview hash", async () => {
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });

    const preview = await createOrderPreview(orderIntent(), config);

    expect(preview.submitted).toBe(false);
    expect(preview.preview_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(preview.estimated_fill?.immediate_fill_size).toBe(10);
  });

  it("rejects MARKET BUY without price at schema validation", async () => {
    const result = await validateOrderIntent(orderIntent({
      order_kind: "MARKET",
      order_type: "FOK",
      price: undefined,
      size: undefined,
      amount: 10,
    }), config);

    expect(result.validation_result.ok).toBe(false);
    expect(result.validation_result.errors.some((error) => error.field === "intent.price")).toBe(true);
  });

  it("rejects MARKET SELL with size at schema validation", async () => {
    const result = await validateOrderIntent(orderIntent({
      side: "SELL",
      order_kind: "MARKET",
      order_type: "FOK",
      price: 0.45,
      amount: 10,
      size: 10,
    }), config);

    expect(result.validation_result.ok).toBe(false);
    expect(result.validation_result.errors.some((error) => error.field === "intent.size")).toBe(true);
  });

  it("rejects GTD expiration inside the 60-second security threshold", async () => {
    const result = await validateOrderIntent(orderIntent({
      order_type: "GTD",
      expiration: Math.floor(Date.now() / 1000) + 30,
    }), config);

    expect(result.validation_result.ok).toBe(false);
    expect(result.validation_result.errors.some((error) => error.field === "intent.expiration")).toBe(true);
  });

  it("surfaces a warning for GTD expiration near the security threshold", async () => {
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });

    const result = await validateOrderIntent(orderIntent({
      order_type: "GTD",
      expiration: Math.floor(Date.now() / 1000) + 75,
    }), config);

    expect(result.validation_result.ok).toBe(true);
    expect(result.validation_result.warnings.some((warning) => warning.field === "expiration")).toBe(true);
  });

  it("rejects post_only with FOK at schema validation", async () => {
    const result = await validateOrderIntent(orderIntent({
      order_kind: "MARKET",
      order_type: "FOK",
      price: 0.55,
      size: undefined,
      amount: 10,
      post_only: true,
    }), config);

    expect(result.validation_result.ok).toBe(false);
    expect(result.validation_result.errors.some((error) => error.field === "intent.post_only")).toBe(true);
  });
});

describe("CLOB execution live gates and cancel preview", () => {
  it("returns a non-submitted result when live trading is disabled", async () => {
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });
    const liveIntent = orderIntent({ execution_mode: "live" });
    const preview = await createOrderPreview(liveIntent, config);

    const result = await submitOrderAfterApprovalCore(liveIntent, preview.preview_hash ?? "", {}, config);

    expect(result.submitted).toBe(false);
    expect(result.approval_status).toBe("failed");
    expect(result.error).toMatchObject({ type: "permission_error" });
  });

  it("fails stale previews that exceed approved bounds", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });

    const result = await submitOrderAfterApprovalCore(
      orderIntent({ execution_mode: "live" }),
      "stale-hash",
      { max_total_cost: 1 },
      enabledConfig,
    );

    expect(result.submitted).toBe(false);
    expect(result.error).toMatchObject({ type: "permission_error" });
  });

  it("rejects stale previews when no explicit bounds were approved", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockResolvedValue({ balance: "100", allowance: "100" });

    const result = await submitOrderAfterApprovalCore(
      orderIntent({ execution_mode: "live" }),
      "stale-hash",
      {},
      enabledConfig,
    );

    expect(result.submitted).toBe(false);
    expect(result.error).toMatchObject({ type: "permission_error" });
  });

  it("normalizes SDK errors into non-submitted results", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockImplementation(async (operation: string, call: (client: unknown) => Promise<unknown>) => {
      if (operation === "getBalanceAllowance") return { balance: "100", allowance: "100" };
      return call({
        createAndPostOrder: async () => {
          throw new Error("sdk failure");
        },
      });
    });
    const liveIntent = orderIntent({ execution_mode: "live" });
    const preview = await createOrderPreview(liveIntent, enabledConfig);

    const result = await submitOrderAfterApprovalCore(liveIntent, preview.preview_hash ?? "", {}, enabledConfig);

    expect(result.submitted).toBe(false);
    expect(result.error).toMatchObject({ type: "unknown_error" });
  });

  it("returns structured error.code when SDK responds success=false", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockImplementation(async (operation: string, call: (client: unknown) => Promise<unknown>) => {
      if (operation === "getBalanceAllowance") return { balance: "100", allowance: "100" };
      if (operation === "updateBalanceAllowance") return undefined;
      return call({
        createAndPostOrder: async () => ({
          success: false,
          errorMsg: "FOK_ORDER_NOT_FILLED_ERROR",
          orderID: "",
        }),
      });
    });
    const liveIntent = orderIntent({ execution_mode: "live" });
    const preview = await createOrderPreview(liveIntent, enabledConfig);

    const result = await submitOrderAfterApprovalCore(liveIntent, preview.preview_hash ?? "", {}, enabledConfig);

    expect(result.submitted).toBe(false);
    expect(result.error).toMatchObject({
      type: "validation_error",
      retryable: false,
      details: { code: "FOK_ORDER_NOT_FILLED_ERROR" },
    });
  });

  it("marks MARKET_NOT_READY success=false responses as retryable", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockImplementation(async (operation: string, call: (client: unknown) => Promise<unknown>) => {
      if (operation === "getBalanceAllowance") return { balance: "100", allowance: "100" };
      if (operation === "updateBalanceAllowance") return undefined;
      return call({
        createAndPostOrder: async () => ({
          success: false,
          errorMsg: "MARKET_NOT_READY",
        }),
      });
    });
    const liveIntent = orderIntent({ execution_mode: "live" });
    const preview = await createOrderPreview(liveIntent, enabledConfig);

    const result = await submitOrderAfterApprovalCore(liveIntent, preview.preview_hash ?? "", {}, enabledConfig);

    expect(result.error).toMatchObject({
      type: "upstream_error",
      retryable: true,
      details: { code: "MARKET_NOT_READY" },
    });
  });

  it("disallows cancel all unless explicitly enabled", async () => {
    mockClobAuthSdkCall.mockResolvedValue([{ id: "order-1", market: "condition-1", asset_id: "token-1" }]);

    const preview = await buildCancelPreview(
      {
        intent: {
          execution_mode: "dry_run",
          cancel_scope: "all",
        },
      },
      config,
    );

    expect(preview.canceled).toBe(false);
    expect(preview.validation_result.ok).toBe(false);
    expect(preview.validation_result.errors[0]?.message).toContain("ALLOW_CANCEL_ALL");
  });
});

describe("CLOB two-step signing and batch submission", () => {
  it("signs a limit order with resolved tick size and builder metadata", async () => {
    const createOrder = vi.fn(async () => ({ maker: "maker", signer: "signer", builder: "builder" }));
    mockClobSdkCall.mockImplementation(async (operation: string) => {
      if (operation === "getOrderBook") return book;
      if (operation === "getTickSize") return "0.01";
      if (operation === "getNegRisk") return false;
      return undefined;
    });
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({ createOrder })
    );
    const builderCode = "0x1111111111111111111111111111111111111111111111111111111111111111";

    const { execution_mode: _executionMode, ...signIntent } = orderIntent().intent;
    const result = await signOrder({ intent: signIntent } as never, { ...config, builderCode, hasBuilderCode: true });

    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ tokenID: "token-1", price: 0.55, size: 10, side: "BUY" }),
      expect.objectContaining({ tickSize: "0.01", negRisk: false }),
    );
    expect(result.builder_code).toBe(builderCode);
    expect(result.signed_order).toMatchObject({ maker: "maker", signer: "signer" });
  });

  it("signs MARKET BUY with amount and without size", async () => {
    const createMarketOrder = vi.fn(async () => ({ maker: "maker" }));
    mockClobSdkCall.mockResolvedValue(book);
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({ createMarketOrder })
    );

    const { execution_mode: _executionMode, ...marketSignIntent } = orderIntent({
        order_kind: "MARKET",
        order_type: "FOK",
        price: 0.55,
        size: undefined,
        amount: 12,
      }).intent;
    await signOrder(
      { intent: marketSignIntent } as never,
      config,
    );

    expect(createMarketOrder).toHaveBeenCalledWith(
      expect.not.objectContaining({ size: expect.anything() }),
      expect.anything(),
    );
    expect(createMarketOrder).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 12 }),
      expect.anything(),
    );
  });

  it("returns a dry-run skeleton for postSignedOrder", async () => {
    const result = await postSignedOrder(
      {
        signed_order: { maker: "maker" },
        order_type: "GTC",
        execution_mode: "dry_run",
      },
      config,
    );

    expect(result.success).toBe(false);
    expect(result.errorMsg).toContain("Dry run");
    expect(mockClobAuthSdkCall).not.toHaveBeenCalled();
  });

  it("requires live trading to post a signed order", async () => {
    await expect(
      postSignedOrder(
        {
          signed_order: { maker: "maker" },
          order_type: "GTC",
          execution_mode: "live",
        },
        config,
      ),
    ).rejects.toMatchObject({ type: "permission_error" });
  });

  it("maps success=false signed-order post responses", async () => {
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({
        postOrder: async () => ({
          success: false,
          errorMsg: "FOK_ORDER_NOT_FILLED_ERROR",
        }),
      })
    );

    const result = await postSignedOrder(
      {
        signed_order: { maker: "maker" },
        order_type: "FOK",
        execution_mode: "live",
      },
      { ...config, liveTradingEnabled: true },
    );

    expect(result.error).toMatchObject({ details: { code: "FOK_ORDER_NOT_FILLED_ERROR" } });
  });

  it("rejects batches over 15 intents at schema validation", async () => {
    await expect(
      submitBatchOrdersAfterApprovalCore(
        { intents: Array.from({ length: 16 }, () => orderIntent({ execution_mode: "live" }).intent) } as never,
        "hash",
        {},
        { ...config, liveTradingEnabled: true },
      ),
    ).rejects.toThrow();
  });

  it("submits a happy batch and reports aggregate counts", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockResolvedValue(book);
    mockClobAuthSdkCall.mockImplementation(async (operation: string, call: (client: unknown) => Promise<unknown>) => {
      if (operation === "getBalanceAllowance") return { balance: "100", allowance: "100" };
      if (operation === "updateBalanceAllowance") return undefined;
      return call({
        createOrder: async () => ({ maker: "maker" }),
        postOrders: async () => [
          { success: true, orderID: "order-1" },
          { success: true, orderID: "order-2" },
          { success: true, orderID: "order-3" },
        ],
      });
    });
    const input = { intents: Array.from({ length: 3 }, () => orderIntent({ execution_mode: "live" }).intent) } as never;
    const preview = await createOrderPreview({ intent: orderIntent({ execution_mode: "live" }).intent }, enabledConfig);
    const batchHash = await submitBatchOrdersAfterApprovalCore(input, "stale", { aggregate_max_total_cost: 100 }, enabledConfig);

    expect(preview.preview_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(batchHash.aggregate).toEqual({ submitted_count: 3, failed_count: 0 });
  });

  it("marks only the failed batch entry when one SDK response is success=false", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockResolvedValue(book);
    mockClobAuthSdkCall.mockImplementation(async (operation: string, call: (client: unknown) => Promise<unknown>) => {
      if (operation === "getBalanceAllowance") return { balance: "100", allowance: "100" };
      if (operation === "updateBalanceAllowance") return undefined;
      return call({
        createOrder: async () => ({ maker: "maker" }),
        postOrders: async () => [
          { success: true, orderID: "order-1" },
          { success: false, errorMsg: "FOK_ORDER_NOT_FILLED_ERROR" },
          { success: true, orderID: "order-3" },
        ],
      });
    });
    const input = { intents: Array.from({ length: 3 }, () => orderIntent({ execution_mode: "live" }).intent) } as never;

    const result = await submitBatchOrdersAfterApprovalCore(input, "stale", { aggregate_max_total_cost: 100 }, enabledConfig);

    expect(result.aggregate).toEqual({ submitted_count: 2, failed_count: 1 });
    expect(result.intents[1]?.error).toMatchObject({ details: { code: "FOK_ORDER_NOT_FILLED_ERROR" } });
  });

  it("rejects stale batch hashes without explicit bounds", async () => {
    const enabledConfig = { ...config, liveTradingEnabled: true };
    mockClobSdkCall.mockResolvedValue(book);

    const result = await submitBatchOrdersAfterApprovalCore(
      { intents: Array.from({ length: 3 }, () => orderIntent({ execution_mode: "live" }).intent) } as never,
      "stale",
      {},
      enabledConfig,
    );

    expect(result.aggregate.failed_count).toBe(3);
    expect(result.intents[0]?.error).toMatchObject({ type: "permission_error" });
  });

  it("round-trips scoring and market price helpers to the SDK", async () => {
    mockClobAuthSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({ areOrdersScoring: async () => ({ "order-1": true, "order-2": false }) })
    );
    mockClobSdkCall.mockImplementation(async (_operation: string, call: (client: unknown) => Promise<unknown>) =>
      call({ calculateMarketPrice: async () => 0.52 })
    );

    await expect(areOrdersScoring({ order_ids: ["order-1", "order-2"] }, config)).resolves.toMatchObject({
      scoring: { "order-1": true, "order-2": false },
    });
    await expect(calculateMarketPrice({ token_id: "token-1", side: "BUY", amount: 10, order_type: "FOK" }, config)).resolves.toMatchObject({
      price: 0.52,
    });
  });
});
