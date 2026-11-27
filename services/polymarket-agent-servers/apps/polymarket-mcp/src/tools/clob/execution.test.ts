import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handleCursorCancelOrderTool,
  handleCursorSubmitOrderTool,
  handleCancelOrderAfterApprovalTool,
  handleSubmitOrderAfterApprovalTool,
} from "./execution.js";

const mocks = vi.hoisted(() => ({
  createOrderPreview: vi.fn(),
  buildCancelPreview: vi.fn(),
  submitOrderAfterApprovalCore: vi.fn(),
  cancelOrderAfterApprovalCore: vi.fn(),
  getConfig: vi.fn(),
}));

vi.mock("polymarket-config", () => ({
  getConfig: mocks.getConfig,
}));

vi.mock("polymarket-client", async () => {
  const actual = await vi.importActual<typeof import("polymarket-client")>("polymarket-client");
  return {
    ...actual,
    createOrderPreview: mocks.createOrderPreview,
    buildCancelPreview: mocks.buildCancelPreview,
    submitOrderAfterApprovalCore: mocks.submitOrderAfterApprovalCore,
    cancelOrderAfterApprovalCore: mocks.cancelOrderAfterApprovalCore,
  };
});

function parseResult(result: { content: Array<{ text: string }> }) {
  return JSON.parse(result.content[0]?.text ?? "{}") as { success: boolean; data: Record<string, unknown> };
}

const config = {
  executionMode: "manual",
  liveTradingEnabled: true,
  liveCancelEnabled: true,
};

const orderPreview = {
  approval_required: true,
  approval_status: "not_required",
  execution_mode: "live",
  live_submission_enabled: true,
  client_order_id: "client-order-1",
  validation_result: { ok: true, errors: [], warnings: [] },
  warnings: [],
  preview_hash: "preview-hash",
  submitted: false,
  canceled: false,
};

const cancelPreview = {
  ...orderPreview,
  client_order_id: "cancel-1",
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("MCP execution elicitation handling", () => {
  it("fails closed when elicitation is unsupported", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.createOrderPreview.mockResolvedValue(orderPreview);

    const result = parseResult(await handleSubmitOrderAfterApprovalTool({}, {}));

    expect(result.success).toBe(true);
    expect(result.data.approval_status).toBe("failed");
    expect(result.data.submitted).toBe(false);
    expect(mocks.submitOrderAfterApprovalCore).not.toHaveBeenCalled();
  });

  it("does not submit when approval is declined", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.createOrderPreview.mockResolvedValue(orderPreview);

    const result = parseResult(
      await handleSubmitOrderAfterApprovalTool(
        {},
        { mcpReq: { elicitInput: vi.fn().mockResolvedValue({ action: "decline" }) } },
      ),
    );

    expect(result.data.approval_status).toBe("declined");
    expect(result.data.submitted).toBe(false);
    expect(mocks.submitOrderAfterApprovalCore).not.toHaveBeenCalled();
  });

  it("does not submit on malformed accepted approval", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.createOrderPreview.mockResolvedValue(orderPreview);

    const result = parseResult(
      await handleSubmitOrderAfterApprovalTool(
        {},
        { mcpReq: { elicitInput: vi.fn().mockResolvedValue({ action: "accept", content: { approve: true, typed_confirmation: "yes" } }) } },
      ),
    );

    expect(result.data.approval_status).toBe("failed");
    expect(result.data.submitted).toBe(false);
    expect(mocks.submitOrderAfterApprovalCore).not.toHaveBeenCalled();
  });

  it("submits only after exact approval acceptance", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.createOrderPreview.mockResolvedValue(orderPreview);
    mocks.submitOrderAfterApprovalCore.mockResolvedValue({ ...orderPreview, approval_status: "accepted", submitted: true });

    const result = parseResult(
      await handleSubmitOrderAfterApprovalTool(
        { intent: {} },
        {
          mcpReq: {
            elicitInput: vi.fn().mockResolvedValue({
              action: "accept",
              content: { approve: true, typed_confirmation: "APPROVE ORDER", max_total_cost: 10 },
            }),
          },
        },
      ),
    );

    expect(result.data.approval_status).toBe("accepted");
    expect(result.data.submitted).toBe(true);
    expect(mocks.submitOrderAfterApprovalCore).toHaveBeenCalledWith(
      { intent: {} },
      "preview-hash",
      { max_total_cost: 10, max_avg_price: undefined },
      config,
    );
  });

  it("does not cancel when approval is canceled", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.buildCancelPreview.mockResolvedValue(cancelPreview);

    const result = parseResult(
      await handleCancelOrderAfterApprovalTool(
        {},
        { mcpReq: { elicitInput: vi.fn().mockResolvedValue({ action: "cancel" }) } },
      ),
    );

    expect(result.data.approval_status).toBe("canceled");
    expect(result.data.canceled).toBe(false);
    expect(mocks.cancelOrderAfterApprovalCore).not.toHaveBeenCalled();
  });

  it("cursor submit bypasses elicitation but still uses the preview hash and gates", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.createOrderPreview.mockResolvedValue(orderPreview);
    mocks.submitOrderAfterApprovalCore.mockResolvedValue({ ...orderPreview, approval_status: "accepted", submitted: true });

    const result = parseResult(await handleCursorSubmitOrderTool({ intent: {} }));

    expect(result.data.approval_status).toBe("accepted");
    expect(result.data.submitted).toBe(true);
    expect(mocks.submitOrderAfterApprovalCore).toHaveBeenCalledWith(
      { intent: {} },
      "preview-hash",
      {},
      config,
    );
  });

  it("cursor submit does not run when live trading is disabled", async () => {
    mocks.getConfig.mockReturnValue({ ...config, liveTradingEnabled: false });
    mocks.createOrderPreview.mockResolvedValue(orderPreview);

    const result = parseResult(await handleCursorSubmitOrderTool({ intent: {} }));

    expect(result.data.approval_status).toBe("failed");
    expect(result.data.submitted).toBe(false);
    expect(mocks.submitOrderAfterApprovalCore).not.toHaveBeenCalled();
  });

  it("cursor cancel bypasses elicitation but still uses the preview hash and gates", async () => {
    mocks.getConfig.mockReturnValue(config);
    mocks.buildCancelPreview.mockResolvedValue(cancelPreview);
    mocks.cancelOrderAfterApprovalCore.mockResolvedValue({ ...cancelPreview, approval_status: "accepted", canceled: true });

    const result = parseResult(await handleCursorCancelOrderTool({ intent: {} }));

    expect(result.data.approval_status).toBe("accepted");
    expect(result.data.canceled).toBe(true);
    expect(mocks.cancelOrderAfterApprovalCore).toHaveBeenCalledWith(
      { intent: {} },
      "preview-hash",
      config,
    );
  });
});
