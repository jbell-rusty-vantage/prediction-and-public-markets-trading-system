import { describe, expect, it } from "vitest";
import {
  mapPolymarketOrderErrorMsg,
  polymarketOrderErrorCodes,
} from "./core/errors.js";

const expected = {
  INVALID_ORDER_MIN_TICK_SIZE: { type: "validation_error", retryable: false },
  INVALID_ORDER_MIN_SIZE: { type: "validation_error", retryable: false },
  INVALID_ORDER_DUPLICATED: { type: "validation_error", retryable: false },
  INVALID_ORDER_NOT_ENOUGH_BALANCE: { type: "permission_error", retryable: false },
  INVALID_ORDER_EXPIRATION: { type: "validation_error", retryable: false },
  INVALID_POST_ONLY_ORDER_TYPE: { type: "validation_error", retryable: false },
  INVALID_POST_ONLY_ORDER: { type: "validation_error", retryable: false },
  FOK_ORDER_NOT_FILLED_ERROR: { type: "validation_error", retryable: false },
  INVALID_ORDER_ERROR: { type: "upstream_error", retryable: true },
  EXECUTION_ERROR: { type: "upstream_error", retryable: true },
  ORDER_DELAYED: { type: "upstream_error", retryable: true },
  DELAYING_ORDER_ERROR: { type: "upstream_error", retryable: true },
  MARKET_NOT_READY: { type: "upstream_error", retryable: true },
} as const;

describe("Polymarket order error mapping", () => {
  it.each(polymarketOrderErrorCodes)("maps %s", (code) => {
    expect(mapPolymarketOrderErrorMsg(`server returned ${code}`)).toEqual({
      code,
      ...expected[code],
    });
  });

  it("maps empty and undefined messages to UNKNOWN_ORDER_ERROR", () => {
    expect(mapPolymarketOrderErrorMsg("")).toEqual({
      code: "UNKNOWN_ORDER_ERROR",
      type: "upstream_error",
      retryable: false,
    });
    expect(mapPolymarketOrderErrorMsg(undefined)).toEqual({
      code: "UNKNOWN_ORDER_ERROR",
      type: "upstream_error",
      retryable: false,
    });
  });

  it("matches mixed-case input", () => {
    expect(mapPolymarketOrderErrorMsg("fok_order_not_filled_error")).toMatchObject({
      code: "FOK_ORDER_NOT_FILLED_ERROR",
      type: "validation_error",
      retryable: false,
    });
  });
});
