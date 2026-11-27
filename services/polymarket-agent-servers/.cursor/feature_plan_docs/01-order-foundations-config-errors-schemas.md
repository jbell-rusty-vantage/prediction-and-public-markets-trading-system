# Plan 01 — Order Foundations: builder config, error mapping, schema tightening

> Scope: steps 1–3 of the order-capability roadmap. Strategy-neutral primitives only.
> Repo: `polymarket-agent-servers` (pnpm monorepo).
> Branch suggestion: `feat/order-foundations`.

## 0. Mandatory pre-read — auth flow is fixed; do not regress it

The CLOB auth flow has already been corrected in this repo to support Polymarket's **Deposit Wallet Migration** for new API users. This is non-negotiable: every change in this plan must preserve it.

Source of truth: <https://docs.polymarket.com/trading/deposit-wallet-migration>

What "fixed" means in this codebase right now:

- `packages/polymarket-config/src/index.ts` lines 131–133:
  - `depositWalletAddress = POLYMARKET_DEPOSIT_WALLET_ADDRESS` (trimmed).
  - `funderAddress = depositWalletAddress || POLYMARKET_FUNDER_ADDRESS` — the deposit wallet address always wins when present.
  - `signatureType = depositWalletAddress ? 3 : (POLYMARKET_SIGNATURE_TYPE ?? 0)` — POLY_1271 is forced on whenever a deposit wallet is configured.
- `packages/polymarket-client/src/surfaces/clob/sdk.ts` `createAuthenticatedClobClient`:
  - Validates `funderAddress` is a real EVM address (`viem.isAddress`).
  - Throws `unauthenticated` if `signatureType === SignatureTypeV2.POLY_1271 && !funderAddress`.
  - Constructs `ClobClient` with `signer` (EOA), `signatureType`, and `funderAddress: depositWallet`.
- The SDK in use is `@polymarket/clob-client-v2-canary 1.0.3-canary.0` — the canary release that supports POLY_1271 + ERC-7739 wrapping (see migration doc, "TypeScript" tab). It also already exposes `BuilderConfig`, `getBuilderTrades`, `postOrders`, etc. — see `packages/polymarket-client/node_modules/@polymarket/clob-client-v2-canary/dist/index.d.ts` lines 32, 142, 250, 346, 399, 487, 802, 852, 933.

Hard rules for any code in this plan:

1. **Never override `maker` or `signer` on a CLOB order.** The SDK derives both from `funderAddress` + `signatureType` automatically. The migration doc warns that mismatched maker/signer fail ERC-1271 validation (see "Common Issues" → "Order is rejected as invalid signature").
2. **Do not introduce a new `ClobClient` constructor path.** Always go through `createAuthenticatedClobClient` / `createL1ClobClient` / `createPublicClobClient` in `surfaces/clob/sdk.ts`. If you add new constructor options (e.g. `builderConfig`), extend those existing helpers — do not bypass them.
3. **Do not rename or repurpose `POLYMARKET_DEPOSIT_WALLET_ADDRESS`, `POLYMARKET_FUNDER_ADDRESS`, `POLYMARKET_SIGNATURE_TYPE`, or `POLYMARKET_PRIVATE_KEY`.** They drive the deposit-wallet branch.
4. **`updateBalanceAllowance` calls must continue to flow through `clobAuthSdkCall`** so the deposit-wallet client is used (signature_type=3 is implicit from the constructor). The migration doc requires balance/allowance sync after funding/approvals (`signature_type=3`) — current code already does this in `syncBalanceAllowanceForOrder` inside `surfaces/clob/execution.ts`.
5. **Builder API key trio (`POLYMARKET_BUILDER_API_KEY/SECRET/PASSPHRASE`)** is the relayer-side credential set used by `@polymarket/builder-signing-sdk` for `WALLET-CREATE` / `WALLET` batches. We are NOT implementing the relayer path in this plan. Store these env vars; do not feed them into `ClobClient`.
6. **Builder code is the only credential needed for CLOB order attribution.** Source: <https://docs.polymarket.com/trading/orders/attribution>: "That's the only credential you need for attribution — no HMAC signing, no separate API key, no special headers."

If a change in this plan would touch the auth flow, stop and confirm before proceeding.

---

## 1. Goals of Plan 01

Land the foundations the next plan (steps 4–6) is going to compose:

1. Builder code wired through config and the authenticated `ClobClient`, so every order placed by this server is attributed.
2. Polymarket's documented order-error vocabulary mapped to typed errors, including the `success: false` envelope path that the SDK does not throw on.
3. Tighter `orderIntentSchema` so MARKET BUY/SELL/price rules and GTD's 60-second security buffer are validated up-front instead of bouncing off the CLOB.

Out of scope for Plan 01 (deferred to Plan 02): two-step `signOrder`/`postSignedOrder`, batch `postOrders`, builder MCP tools, `getBuilderTrades`, scoring/calculator helpers.

---

## 2. Polymarket reference material

Read these before coding:

- Create Order — order types, statuses, error vocabulary, market-order pricing semantics: <https://docs.polymarket.com/trading/orders/create>. Local snapshot: `apps/polymarket-mcp/docs/polymarket.llms.txt`.
- Order Attribution — builder code semantics: <https://docs.polymarket.com/trading/orders/attribution>.
- Deposit Wallet Migration — the auth flow that must not break: <https://docs.polymarket.com/trading/deposit-wallet-migration>.

Key facts to encode:

- Order types: `GTC`, `GTD`, `FOK`, `FAK`. LIMIT ⇒ `{GTC, GTD}`; MARKET ⇒ `{FOK, FAK}`.
- Market BUY: `amount` is dollars. Market SELL: `amount` is shares (the SDK reuses `amount` for both — we keep this semantic).
- Market orders: `price` is the worst-price slippage limit. Required.
- GTD: a security threshold of one minute applies. To get effective lifetime N seconds, set `expiration = now + 60 + N`.
- Post-only is GTC/GTD only (SDK refuses with FOK/FAK).
- Documented error codes (must map): `INVALID_ORDER_MIN_TICK_SIZE`, `INVALID_ORDER_MIN_SIZE`, `INVALID_ORDER_DUPLICATED`, `INVALID_ORDER_NOT_ENOUGH_BALANCE`, `INVALID_ORDER_EXPIRATION`, `INVALID_POST_ONLY_ORDER_TYPE`, `INVALID_POST_ONLY_ORDER`, `FOK_ORDER_NOT_FILLED_ERROR`, `INVALID_ORDER_ERROR`, `EXECUTION_ERROR`, `ORDER_DELAYED`, `DELAYING_ORDER_ERROR`, `MARKET_NOT_READY`.
- Documented order statuses: `live`, `matched`, `delayed`, `unmatched`.

---

## 3. Codebase reference points

Read before changing anything:

- Repo layout rule: `.cursor/rules/polymarket-api-organization.mdc`.
- Config: `packages/polymarket-config/src/index.ts` (env schema + cached `PolymarketConfig`).
- Client SDK wrapper: `packages/polymarket-client/src/surfaces/clob/sdk.ts`.
- Execution surface: `packages/polymarket-client/src/surfaces/clob/execution.ts`.
- Account surface (heartbeat, balance, derive): `packages/polymarket-client/src/surfaces/clob/account.ts`.
- Errors core: `packages/polymarket-client/src/core/errors.ts`.
- Schemas (everything): `packages/polymarket-schemas/src/index.ts`. Specifically:
  - `errorTypeSchema` (line 4–18) — the typed error union.
  - `errorEnvelopeSchema` (line 20–27).
  - `orderIntentSchema` (line 314–365) and `cancelIntentSchema` (line 368–394).
  - `executionToolResultSchema` (line 450–467).
- MCP execution tools: `apps/polymarket-mcp/src/tools/clob/execution.ts`.
- MCP account tools: `apps/polymarket-mcp/src/tools/clob/account.ts`.
- Existing tests:
  - `packages/polymarket-client/src/clob-execution.test.ts`
  - `packages/polymarket-client/src/clob-auth.test.ts`
- SDK type surface (do not edit, just consult): `packages/polymarket-client/node_modules/@polymarket/clob-client-v2-canary/dist/index.d.ts`. Important lines: 32 (`BuilderConfig`), 142 (`BuilderTradeParams`), 250 (`BuilderFeeRates`), 346 (`BuilderTrade`), 487/529/583/627 (`builderCode` on user-order types), 852/870/876 (`ClobClient` constructor accepts `builderConfig`), 933 (`getBuilderTrades`).

Existing `.env.example` has stale `POLY_BUILDER_*` entries. Replace them with the canonical names below.

---

## 4. Step 1 — Config + builder code wiring

### 4.1 `packages/polymarket-config/src/index.ts`

Add to `envSchema` (alphabetical insert beside the other `POLYMARKET_*` keys):

- `POLYMARKET_BUILDER_CODE: z.string().default("")` — bytes32 hex (validated below, not in zod itself).
- `POLYMARKET_BUILDER_API_KEY: z.string().default("")`
- `POLYMARKET_BUILDER_SECRET: z.string().default("")`
- `POLYMARKET_BUILDER_PASSPHRASE: z.string().default("")`

Add to `PolymarketConfig`:

```ts
builderCode: string; // "" when unset
builderApiCredentials: PolymarketApiCredentials | undefined;
hasBuilderCode: boolean;
hasBuilderApiCredentials: boolean;
```

In `getConfig`:

- Trim `POLYMARKET_BUILDER_CODE`. If non-empty, validate it matches `/^0x[0-9a-fA-F]{64}$/` (bytes32 hex). On failure, throw a clear error message that names the env var and points at the builder profile URL `https://polymarket.com/settings?tab=builder`. Do NOT silently coerce — a malformed builder code will go onchain and break attribution.
- Build `builderApiCredentials` mirror of `normalizeApiCredentials` for the builder trio.
- Set `hasBuilderCode = builderCode.length > 0`.
- Set `hasBuilderApiCredentials` requiring all three fields populated.

### 4.2 `packages/polymarket-client/src/surfaces/clob/sdk.ts`

Threading rule: `builderConfig` is attached only to the **authenticated** client (`createAuthenticatedClobClient`). Do not attach it to the public client. Do not attach it to the L1 client (`createL1ClobClient`) — L1 is used to derive API credentials, not to place orders.

In `createAuthenticatedClobClient`, after the existing deposit-wallet validation:

```ts
const builderConfig = config.hasBuilderCode
  ? { builderCode: config.builderCode }
  : undefined;

return new ClobClient({
  host: config.clobBaseUrl,
  chain: config.chainId as Chain,
  signer: createSigner(config),
  creds: config.apiCredentials,
  signatureType: config.signatureType as never,
  funderAddress: config.funderAddress || undefined,
  builderConfig, // <— new line; do not change the lines around it
  retryOnError: false,
  throwOnError: true,
});
```

This is the only constructor change in the entire plan. It is orthogonal to the deposit-wallet flow — `builderConfig` lives on its own field on `ClobClientOptions` (see `index.d.ts` line 852), and the SDK serializes the builder code into the order's onchain `builder` field regardless of `signatureType`.

### 4.3 `.env.example` (Already completed) those env vars are in the .env file

Replace the legacy entries:

- Remove: `POLY_BUILDER_API_KEY`, `POLY_BUILDER_SECRET`, `POLY_BUILDER_PASSPHRASE`, `DRY_RUN`.
- Add (with mock placeholders):
  - `POLYMARKET_BUILDER_CODE=0x0000000000000000000000000000000000000000000000000000000000000000`
  - `POLYMARKET_BUILDER_API_KEY=mock_builder_api_key`
  - `POLYMARKET_BUILDER_SECRET=mock_builder_secret`
  - `POLYMARKET_BUILDER_PASSPHRASE=mock_builder_passphrase`

Leave deposit-wallet/funder/signature-type lines untouched.

### 4.4 Tests

Add to `packages/polymarket-client/src/clob-auth.test.ts`:

- "passes builderConfig to ClobClient when POLYMARKET_BUILDER_CODE is set" — mock the `ClobClient` constructor (vi.spyOn / vi.mock) and assert the `builderConfig.builderCode` argument equals the env value.
- "omits builderConfig when POLYMARKET_BUILDER_CODE is empty" — assert `builderConfig` is `undefined`.
- "still forces signatureType=3 when deposit wallet is set with a builder code" — sanity that we did not regress the deposit-wallet branch.
- "rejects malformed POLYMARKET_BUILDER_CODE" — non-bytes32 string throws from `getConfig()` with a message naming the env var.

Add to `packages/polymarket-config` tests if any exist; otherwise these auth-side tests cover it.

---

## 5. Step 2 — Polymarket order-error mapping

Errors arrive in two paths:

- **Thrown** by the SDK on HTTP 4xx/5xx — already wrapped by `clobAuthSdkCall` in `surfaces/clob/sdk.ts`.
- **Returned** by the SDK as `{ success: false, errorMsg: "FOK_ORDER_NOT_FILLED_ERROR", ... }` for business-logic rejections. Currently `submitOrderAfterApprovalCore` only sets `submitted: raw.success !== false` and silently keeps the response (`apps/polymarket-mcp/src/tools/clob/execution.ts` and `surfaces/clob/execution.ts` lines ~607–619). This is the gap.

### 5.1 `packages/polymarket-client/src/core/errors.ts`

Add a pure function (no I/O):

```ts
export type PolymarketOrderErrorCode =
  | "INVALID_ORDER_MIN_TICK_SIZE"
  | "INVALID_ORDER_MIN_SIZE"
  | "INVALID_ORDER_DUPLICATED"
  | "INVALID_ORDER_NOT_ENOUGH_BALANCE"
  | "INVALID_ORDER_EXPIRATION"
  | "INVALID_POST_ONLY_ORDER_TYPE"
  | "INVALID_POST_ONLY_ORDER"
  | "FOK_ORDER_NOT_FILLED_ERROR"
  | "INVALID_ORDER_ERROR"
  | "EXECUTION_ERROR"
  | "ORDER_DELAYED"
  | "DELAYING_ORDER_ERROR"
  | "MARKET_NOT_READY"
  | "UNKNOWN_ORDER_ERROR";

export function mapPolymarketOrderErrorMsg(
  errorMsg: string | undefined,
): { code: PolymarketOrderErrorCode; type: ErrorType; retryable: boolean } { ... }
```

Mapping table (use this exact mapping; `type` values are from `errorTypeSchema` in `packages/polymarket-schemas/src/index.ts` lines 4–18):

| errorMsg substring (case-insensitive contains) | `code`                             | `type`             | `retryable` |
| ---------------------------------------------- | ---------------------------------- | ------------------ | ----------- |
| `INVALID_ORDER_MIN_TICK_SIZE`                  | `INVALID_ORDER_MIN_TICK_SIZE`      | `validation_error` | false       |
| `INVALID_ORDER_MIN_SIZE`                       | `INVALID_ORDER_MIN_SIZE`           | `validation_error` | false       |
| `INVALID_ORDER_DUPLICATED`                     | `INVALID_ORDER_DUPLICATED`         | `validation_error` | false       |
| `INVALID_ORDER_NOT_ENOUGH_BALANCE`             | `INVALID_ORDER_NOT_ENOUGH_BALANCE` | `permission_error` | false       |
| `INVALID_ORDER_EXPIRATION`                     | `INVALID_ORDER_EXPIRATION`         | `validation_error` | false       |
| `INVALID_POST_ONLY_ORDER_TYPE`                 | `INVALID_POST_ONLY_ORDER_TYPE`     | `validation_error` | false       |
| `INVALID_POST_ONLY_ORDER`                      | `INVALID_POST_ONLY_ORDER`          | `validation_error` | false       |
| `FOK_ORDER_NOT_FILLED_ERROR`                   | `FOK_ORDER_NOT_FILLED_ERROR`       | `validation_error` | false       |
| `INVALID_ORDER_ERROR`                          | `INVALID_ORDER_ERROR`              | `upstream_error`   | true        |
| `EXECUTION_ERROR`                              | `EXECUTION_ERROR`                  | `upstream_error`   | true        |
| `ORDER_DELAYED`                                | `ORDER_DELAYED`                    | `upstream_error`   | true        |
| `DELAYING_ORDER_ERROR`                         | `DELAYING_ORDER_ERROR`             | `upstream_error`   | true        |
| `MARKET_NOT_READY`                             | `MARKET_NOT_READY`                 | `upstream_error`   | true        |
| (anything else, including `undefined`)         | `UNKNOWN_ORDER_ERROR`              | `upstream_error`   | false       |

Notes:

- `INVALID_ORDER_NOT_ENOUGH_BALANCE` is `permission_error` (not validation) because the intent is well-formed; the account state is the blocker. This matches how `clobAuthSdkCall` already classifies "maker address not allowed" / "deposit wallet flow" cases.
- Also export a constant array of all known codes for reuse in tests.

### 5.2 `packages/polymarket-client/src/surfaces/clob/execution.ts`

Add a small post-processor that turns a `{ success: false, errorMsg }` response into a structured envelope without throwing:

```ts
function applyOrderResponseError(
  raw: Record<string, unknown>,
): { error?: ErrorEnvelope; submitted: boolean } { ... }
```

Wire it into `submitOrderAfterApprovalCore` right where the response is currently destructured (around lines 607–619 of the current `execution.ts`). When `raw.success === false`, build a `PolymarketApiError` from `mapPolymarketOrderErrorMsg(raw.errorMsg)` and stash a `normalizePolymarketError(err)` envelope on the returned `ExecutionToolResult`. Keep `submitted: false`. Preserve the raw `polymarket_response` exactly as today.

Do the same in any new submission paths added later (Plan 02 will reuse this helper).

### 5.3 `apps/polymarket-mcp/src/tools/clob/execution.ts`

No structural change — the new `error` field already flows through `runTool` / `toolText` because `ExecutionToolResult.error` is `unknown`. Just confirm the existing `nonExecuted` helper path also calls into `applyOrderResponseError` if it's handed a `success: false` response from a future code path (it does not today).

### 5.4 Heartbeat 400-with-rotated-id (small carve-out)

`packages/polymarket-client/src/surfaces/clob/account.ts` `sendHeartbeat`: detect the documented "expired heartbeat" 400 response shape (it returns a corrected `heartbeat_id`). Today the call goes through `clobAuthSdkCall` which converts the 400 into a thrown `PolymarketApiError`. If `error.body` (or `details.body`) contains a `heartbeat_id` string, return `{ rotated: true, heartbeat_id, error_msg }` instead of bubbling the throw. Add one targeted test in `clob-auth.test.ts`.

This is the only error-path behavioural change outside the order envelope.

### 5.5 Tests

Add `packages/polymarket-client/src/clob-error-mapping.test.ts`:

- One case per documented code (table-driven; iterate over the constant array).
- Empty/undefined `errorMsg` returns `UNKNOWN_ORDER_ERROR`.
- Mixed-case input still matches (`fok_order_not_filled_error`).

Extend `clob-execution.test.ts`:

- "submitOrderAfterApprovalCore returns structured error.code when SDK responds success=false" — mock `clobAuthSdkCall` to return `{ success: false, errorMsg: "FOK_ORDER_NOT_FILLED_ERROR", orderID: "" }` and assert `result.submitted === false`, `result.error.details.code === "FOK_ORDER_NOT_FILLED_ERROR"`, `result.error.retryable === false`, `result.error.type === "validation_error"`.
- A second case for `MARKET_NOT_READY` proving `retryable === true`.

---

## 6. Step 3 — Schema tightening

Edit `packages/polymarket-schemas/src/index.ts` `orderIntentSchema` (lines 314–365). Keep the schema signature stable (still `z.object({...}).strict().superRefine(...)`); only refine validation logic.

### 6.1 MARKET orders require `price`

Today `price` is optional and the slippage worst-price limit is silently absent. In `superRefine`:

```ts
if (input.order_kind === "MARKET" && input.price === undefined) {
  ctx.addIssue({
    code: "custom",
    path: ["price"],
    message:
      "MARKET orders require price as a worst-price slippage limit (0 < price < 1).",
  });
}
```

### 6.2 MARKET BUY uses `amount` (USDC), MARKET SELL uses `amount` (shares)

The SDK uses a single `amount` field on `UserMarketOrderV1/V2` for both sides (see `index.d.ts` lines 489–530, 589–628). Our schema currently lets the caller send either `amount` or `size` for SELL, which is ambiguous and the existing client code papers over it (`amount: orderIntent.side === "SELL" ? orderIntent.size ?? orderIntent.amount : orderIntent.amount`).

Tighten:

```ts
if (input.order_kind === "MARKET") {
  if (input.amount === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["amount"],
      message:
        input.side === "BUY"
          ? "MARKET BUY requires amount (USDC dollars to spend)."
          : "MARKET SELL requires amount (shares to sell).",
    });
  }
  if (input.size !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["size"],
      message: "MARKET orders use amount, not size. Remove size.",
    });
  }
}
```

Update `packages/polymarket-client/src/surfaces/clob/execution.ts`:

- `submitOrderAfterApprovalCore` MARKET branch (around lines 592–602): pass `amount: orderIntent.amount` for both BUY and SELL. Drop the `?? orderIntent.size` fallback.
- `addBalanceWarnings` (around lines 152–162): the SELL `required` calc that currently uses `intent.size ?? intent.amount` should just use `intent.amount` for MARKET SELL.
- `createOrderPreview` calling `estimateMarketFill` (around lines 392–401): swap `size: parsed.intent.size` for nothing — only pass `amount` for MARKET (BUY _or_ SELL). For MARKET SELL the `estimateMarketFill` consumer in `surfaces/clob/execution.ts` (lines 335–360) interprets `amount` as shares because the loop logic in `estimateAgainstBook` consumes `target.shares` when `target.amount` is undefined; we'll fork the call: BUY → `{ amount: parsed.intent.amount }`; SELL → `{ shares: parsed.intent.amount }`.

This is a small refactor — keep the diff tight and let TypeScript drive you.

### 6.3 GTD 60-second security buffer

Today validation in `validateParsedOrderIntent` only rejects `expiration <= now`. Tighten in the schema (so every entry point gets it) and downgrade the buffer-check to a warning in the client (since wall-clock skew between the agent and the CLOB is real).

Schema (hard error):

```ts
if (input.order_type === "GTD" && input.expiration !== undefined) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (input.expiration <= nowSeconds + 60) {
    ctx.addIssue({
      code: "custom",
      path: ["expiration"],
      message:
        "GTD expiration must be at least 60 seconds in the future (Polymarket security threshold).",
    });
  }
}
```

Client-side warning in `validateParsedOrderIntent` (extra defense in depth, soft):

```ts
if (intent.order_type === "GTD" && intent.expiration !== undefined) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (intent.expiration < nowSeconds + 90) {
    warnings.push(
      issue(
        "GTD expiration is within 30 seconds of the 60-second security threshold; small clock skew may cause rejection.",
        "expiration",
        "warning",
      ),
    );
  }
}
```

Remove the existing `expiration <= nowSeconds` error in the client validator since the schema now covers it (avoid duplicate errors).

### 6.4 Post-only stays GTC/GTD only

Already in the schema (line 359). Leave as-is, but add a unit test confirming the rule.

### 6.5 Tests

Update existing `clob-execution.test.ts`:

- Replace any MARKET fixture that uses `size` with `amount`.
- Add: "MARKET BUY without price is rejected by orderIntentSchema".
- Add: "MARKET SELL with size is rejected by orderIntentSchema".
- Add: "GTD with expiration < now + 60 is rejected by orderIntentSchema".
- Add: "GTD with expiration in [now+60, now+90] surfaces a warning from validateParsedOrderIntent".
- Add: "post_only with FOK is rejected by orderIntentSchema".

---

## 7. Doctor coverage (small additive change)

`packages/polymarket-client/src/doctor/clob-auth.ts`: add a non-network check that surfaces `hasBuilderCode` and the bytes32 fingerprint of the configured builder code (first 8 + last 8 chars). Keep this read-only and offline. No call to `getBuilderTrades` yet — that lands in Plan 02.

---

## 8. Acceptance criteria

The branch is ready when all of the following are true:

- [ ] `pnpm --filter polymarket-config typecheck && pnpm --filter polymarket-config build` pass.
- [ ] `pnpm --filter polymarket-schemas typecheck && pnpm --filter polymarket-schemas build` pass.
- [ ] `pnpm --filter polymarket-client typecheck && pnpm --filter polymarket-client build && pnpm --filter polymarket-client test` pass.
- [ ] `pnpm --filter polymarket-mcp typecheck && pnpm --filter polymarket-mcp build` pass.
- [ ] `clob-auth.test.ts` includes new tests for the deposit-wallet + builder-code interaction; the existing "defaults deposit-wallet configs to POLY_1271 signature type" test still passes unchanged.
- [ ] New `clob-error-mapping.test.ts` covers every documented Polymarket order error code.
- [ ] `clob-execution.test.ts` exercises the new schema rejections and the structured `success: false` error envelope.
- [ ] `.env.example` reflects the canonical `POLYMARKET_BUILDER_*` names.
- [ ] Manual smoke check (offline, mock SDK only): `validateOrderIntent` rejects MARKET-without-price, MARKET-SELL-with-size, and short-fuse GTD; rebuilds an `ExecutionToolResult.error` envelope with `details.code` set when the SDK returns `success: false`.
- [ ] Grep `rg -n 'maker:|signer:' packages/polymarket-client/src` returns no overrides on order objects (you must not be hand-setting these).
- [ ] Grep `rg -n 'POLY_BUILDER_' .env.example` returns 0 matches.

---

## 9. Sequencing within this plan

1. Step 1 (config + SDK constructor wiring + `.env.example` + tests). Smallest scope; merge first if you want to ship in pieces.
2. Step 2 (error mapping + heartbeat carve-out + tests). Depends on nothing from Step 1 but should land second so its tests can also assert builder code in passing fixtures.
3. Step 3 (schema tightening). Will require touching existing test fixtures — do this last in the branch so the diff is clear.

Plan 02 (`02-order-execution-batch-builder-tools.md`) picks up directly after this and assumes all of the above is in place.
