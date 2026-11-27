# Plan 02 — Order Execution: two-step signing, batch orders, builder tools

> Scope: steps 4–6 of the order-capability roadmap. Strategy-neutral primitives only.
> Repo: `polymarket-agent-servers` (pnpm monorepo).
> Branch suggestion: `feat/order-execution-builder-tools`.
> Prerequisite: Plan 01 (`01-order-foundations-config-errors-schemas.md`) must be merged. This plan assumes builder code is already wired into `createAuthenticatedClobClient`, the order-error mapper exists, and the schema enforces MARKET-requires-price / MARKET-uses-amount-only / GTD-60s-buffer / post-only-GTC-or-GTD.

## 0. Mandatory pre-read — auth flow is fixed; do not regress it

The CLOB auth flow already supports Polymarket's **Deposit Wallet Migration** for new API users (`signatureType = 3` / POLY_1271, ERC-7739-wrapped order signature, `funderAddress = depositWallet`). Plan 01 confirmed and locked in this behaviour. Plan 02 must preserve it.

Source of truth: <https://docs.polymarket.com/trading/deposit-wallet-migration>.

What this means for the new code in this plan:

- The migration doc (`Place CLOB Orders`) shows the on-the-wire order body with `maker = signer = depositWallet`, `signatureType = 3`, and an ERC-7739-wrapped `signature`. The SDK builds this for you when `ClobClient` is constructed via `createAuthenticatedClobClient` with `signatureType = POLY_1271` and `funderAddress = depositWallet`. **All new functions in this plan must go through `clobAuthSdkCall(...)` so they reuse that constructor.** Do not call `new ClobClient(...)` anywhere in this plan.
- For batch orders, the SDK's `postOrders(args, postOnly?, deferExec?)` accepts an array of `{ order: SignedOrder, orderType }` (see `packages/polymarket-client/node_modules/@polymarket/clob-client-v2-canary/dist/index.d.ts` line 945). Each `SignedOrder` carries its own `maker`, `signer`, `signatureType`, and ERC-1271 signature already; we never patch them.
- For the two-step path, `createOrder` / `createMarketOrder` (`index.d.ts` lines 938–939) sign via the deposit wallet's ERC-1271 wrapper automatically when the client is configured for POLY_1271. **Never re-sign** a returned `SignedOrder` and never mutate `order.maker`, `order.signer`, `order.signatureType`, or `order.signature`. Treat `SignedOrder` as opaque between `createOrder` and `postOrder`.
- `getBuilderTrades` requires a `builder_code` query param (`index.d.ts` line 142). It is read-only L2 auth — use `clobAuthSdkCall`, not the public client. The builder code value comes from `config.builderCode` (set in Plan 01).
- `createBuilderApiKey` / `getBuilderApiKeys` / `revokeBuilderApiKey` (`index.d.ts` lines 959–961) issue/manage credentials scoped to the builder profile. **These are destructive credential operations and must be feature-gated and approval-gated** the same way live order submission is — never run them without an explicit env flag and approval gate (or Cursor-variant typed confirmation).
- Builder API key trio (`POLYMARKET_BUILDER_API_KEY/SECRET/PASSPHRASE` in config) belongs to the **relayer / `@polymarket/builder-signing-sdk`** path used to deploy and operate the deposit wallet. We are NOT implementing relayer flows in this plan. Continue to keep them in config but unused.

Hard rules:

1. Do not write `new ClobClient(...)` anywhere outside `surfaces/clob/sdk.ts`.
2. Do not override `maker`, `signer`, `signatureType`, or `signature` on any order object.
3. Do not skip the approval gate on any state-changing tool. The four existing tools (`submit_order_after_approval`, `cancel_order_after_approval`, `cursor_submit_order`, `cursor_cancel_order`) are the template — copy their structure exactly for new destructive tools.
4. Do not reuse the `cursor_*` variant pattern for read-only tools. Cursor variants exist only because Cursor's MCP bridge does not support elicitation; read-only tools never need elicitation.
5. Builder code attribution must keep working for every order placed by every new tool in this plan. If you find a code path that calls `createOrder` / `createMarketOrder` / `postOrder` / `postOrders` and bypasses `createAuthenticatedClobClient`, that is a bug — fix it before shipping.

If a change in this plan would touch the auth flow, stop and confirm before proceeding.

---

## 1. Goals of Plan 02

1. **Two-step sign-then-submit primitives** so the agent can sign locally, inspect, and post separately. This is also the foundation for batching.
2. **Batch order submission** (up to 15 orders in a single CLOB call) with a single approval gate.
3. **Builder surface**: `getBuilderTrades`, `getBuilderFeeRates`, a builder status snapshot, and (gated) builder API key management. Plus a couple of small read-only helpers that fall in the same area: `isOrderScoring`, `areOrdersScoring`, `calculateMarketPrice`.

Out of scope (deferred): relayer client (`WALLET-CREATE` / `WALLET` batches), websocket subscriptions, heartbeat daemon, persistence, autonomous re-pricing, scheduled deep research.

---

## 2. Polymarket reference material

Read these before coding:

- Create Order — including the **Two-Step Sign Then Submit**, **Batch Orders** (≤15), **Post-Only Orders**, and the response/status/error vocabulary: <https://docs.polymarket.com/trading/orders/create>. Local snapshot: `apps/polymarket-mcp/docs/polymarket.llms.txt`.
- Order Attribution — `getBuilderTrades` shape and rules: <https://docs.polymarket.com/trading/orders/attribution>.
- Cancel Orders (already exposed; you will reuse, not extend): <https://docs.polymarket.com/trading/orders/cancel>.
- Deposit Wallet Migration — auth flow constraints described in §0: <https://docs.polymarket.com/trading/deposit-wallet-migration>.

Key facts to encode:

- Batch limit: **up to 15 orders per `postOrders` call**. Reject 16+ at the schema level.
- Post-only is GTC or GTD only — already enforced in Plan 01's schema; carry through to two-step paths and batch paths.
- `deferExec` is an SDK-level boolean on `postOrder` / `postOrders`. Surface it but default to `false`.
- `BuilderTrade` fields (from `index.d.ts` lines 346–370): `id`, `tradeType`, `takerOrderHash`, `builder`, `market`, `assetId`, `side`, `size`, `sizeUsdc`, `price`, `status`, `outcome`, `outcomeIndex`, `owner`, `maker`, `transactionHash`, `matchTime`, `bucketIndex`, `fee`, `feeUsdc`, `err_msg?`, `createdAt`, `updatedAt`.
- `BuilderFeeRates` shape: `{ [builderCode]: { maker: number; taker: number } }` (`index.d.ts` lines 250–255).
- `BuilderTradesResponse` is paginated (cursor-based), same convention as `getTradesPaginated`.

---

## 3. Codebase reference points

Read before changing anything:

- Repo layout rule: `.cursor/rules/polymarket-api-organization.mdc`.
- Plan 01 outputs (must already be in `main` or your base branch):
  - `packages/polymarket-config/src/index.ts` — `builderCode`, `hasBuilderCode`, builder API trio.
  - `packages/polymarket-client/src/surfaces/clob/sdk.ts` — `createAuthenticatedClobClient` now passes `builderConfig`.
  - `packages/polymarket-client/src/core/errors.ts` — `mapPolymarketOrderErrorMsg` + `PolymarketOrderErrorCode`.
  - `packages/polymarket-schemas/src/index.ts` — tightened `orderIntentSchema`.
- Surfaces you will extend:
  - `packages/polymarket-client/src/surfaces/clob/execution.ts` — add `signOrder`, `postSignedOrder`, batch core; reuse helpers (`validateParsedOrderIntent`, `applyOrderResponseError` from Plan 01, `hashPreview`, `boundsSatisfied`, etc.).
  - `packages/polymarket-client/src/surfaces/clob/account.ts` — small helpers for scoring/calculator are fine here, OR put them in execution. Prefer execution since they're order-related.
- New file you will add: `packages/polymarket-client/src/surfaces/clob/builder.ts` — builder-only surface. Mirror style from `account.ts`.
- MCP tools you will extend / add:
  - `apps/polymarket-mcp/src/tools/clob/execution.ts` — register the new sign/post/batch tools (read-only `sign_order`, destructive `post_signed_order_after_approval` + `cursor_post_signed_order`, destructive `submit_batch_orders_after_approval` + `cursor_submit_batch_orders`).
  - New file: `apps/polymarket-mcp/src/tools/clob/builder.ts`.
  - `apps/polymarket-mcp/src/tools/register.ts` — wire the new builder file in.
- Index files to update:
  - `packages/polymarket-client/src/index.ts` — export `./surfaces/clob/builder.js`.
- SDK type surface (do not edit, just consult): `packages/polymarket-client/node_modules/@polymarket/clob-client-v2-canary/dist/index.d.ts`. Important lines:
  - 487 / 529 / 583 / 627 — `builderCode` is per-order overridable on `UserOrderV1/V2` and `UserMarketOrderV1/V2`.
  - 533–535 — `PostOrdersV2Args = { order: SignedOrderV2, orderType }`.
  - 631–634 — `PostOrdersArgs = { order: SignedOrder, orderType }`.
  - 938–945 — `createOrder`, `createMarketOrder`, `createAndPostOrder`, `createAndPostMarketOrder`, `getOpenOrders`, `getPreMigrationOrders`, `postOrder`, `postOrders`.
  - 933 — `getBuilderTrades(params: BuilderTradeParams, next_cursor?: string): Promise<BuilderTradesResponse>`.
  - 950–951 — `isOrderScoring`, `areOrdersScoring`.
  - 958 — `calculateMarketPrice(tokenID, side, amount, orderType?)`.
  - 959–961 — `createBuilderApiKey`, `getBuilderApiKeys`, `revokeBuilderApiKey`.

---

## 4. Step 4 — Two-step sign + post primitives

### 4.1 Schemas (`packages/polymarket-schemas/src/index.ts`)

Add (and export) the following in the `clob/execution` block, near the existing `orderIntentInputSchema`:

```ts
export const signedOrderShapeSchema = z.object({
  // We treat the SDK SignedOrder as opaque. Validate that it is at least an object;
  // the SDK shape (V1 vs V2) is exact-matched by the SDK at post time.
  // Use z.record + .passthrough to avoid coupling to internal field churn.
}).passthrough();

export const signOrderInputSchema = z.object({
  intent: orderIntentSchema.omit({ execution_mode: true }),
}).strict();

export const postSignedOrderInputSchema = z.object({
  signed_order: signedOrderShapeSchema,
  order_type: orderTypeSchema,                 // GTC | GTD | FOK | FAK
  post_only: z.boolean().default(false),
  defer_exec: z.boolean().default(false),
  execution_mode: orderExecutionModeSchema,
  client_order_id: z.string().trim().min(1).optional(),
  strategy_intent_id: z.string().trim().min(1).optional(),
}).strict().superRefine((input, ctx) => {
  if (input.post_only && (input.order_type === "FOK" || input.order_type === "FAK")) {
    ctx.addIssue({ code: "custom", path: ["post_only"], message: "post_only is not supported for FOK/FAK orders." });
  }
});
```

Output schemas:

```ts
export const signedOrderResultSchema = z.object({
  signed_order: signedOrderShapeSchema,
  owner: z.string(),                           // CLOB API key (= apiCredentials.key)
  order_kind: orderKindSchema,
  order_type: orderTypeSchema,
  tick_size: z.enum(["0.1", "0.01", "0.001", "0.0001"]).optional(),
  neg_risk: z.boolean().optional(),
  builder_code: z.string().optional(),         // bytes32; whatever was attached
  observed_at: z.string(),
}).passthrough();

export const postOrderResponseSchema = z.object({
  success: z.boolean(),
  errorMsg: z.string().optional(),
  orderID: z.string().optional(),
  status: z.enum(["live", "matched", "delayed", "unmatched"]).optional(),
  takingAmount: z.string().optional(),
  makingAmount: z.string().optional(),
  transactionsHashes: z.array(z.string()).default([]),
  observed_at: z.string(),
  error: errorEnvelopeSchema.optional(),       // populated by applyOrderResponseError on success=false
}).passthrough();
```

Add corresponding `z.input` / `z.infer` exports at the bottom of the file alongside the existing exports (lines ~1064–1075).

### 4.2 Client primitives (`packages/polymarket-client/src/surfaces/clob/execution.ts`)

Add three pure functions. All three must use `clobAuthSdkCall` so they go through the deposit-wallet-aware constructor and inherit the builder config from Plan 01.

```ts
export async function signOrder(
  input: SignOrderInput,
  config: PolymarketConfig = getConfig(),
): Promise<SignedOrderResult> {
  // 1. orderIntentSchema-style validation, but execution_mode is already stripped.
  //    Reuse validateParsedOrderIntent (skip checkBalances; signing alone shouldn't gate on balance).
  // 2. Resolve tickSize / negRisk from validated intent.
  // 3. Branch on order_kind:
  //    - LIMIT  -> client.createOrder({ tokenID, price, size, side, expiration, builderCode? }, { tickSize, negRisk })
  //    - MARKET -> client.createMarketOrder({ tokenID, price, amount, side, orderType, builderCode? }, { tickSize, negRisk })
  // 4. builderCode: do NOT pass per-order; let the constructor's BuilderConfig fill the order's builder field.
  //    (Per-order override is a future-only knob; YAGNI for this plan.)
  // 5. Return { signed_order, owner: config.apiCredentials.key, order_kind, order_type, tick_size, neg_risk, builder_code: config.builderCode || undefined, observed_at }.
}
```

```ts
export async function postSignedOrder(
  input: PostSignedOrderInput,
  config: PolymarketConfig = getConfig(),
): Promise<PostOrderResponse> {
  // 1. Schema-validate.
  // 2. ensureLiveOrderAllowed(config) when input.execution_mode === "live"; otherwise return a dry-run skeleton.
  // 3. clobAuthSdkCall("postOrder", c => c.postOrder(signed_order, OrderType[order_type], post_only, defer_exec)).
  // 4. Pass the raw response through normalizeOrderResponse + applyOrderResponseError (from Plan 01).
}
```

```ts
export async function submitBatchOrdersAfterApprovalCore(
  input: { intents: ParsedOrderIntent[]; post_only?: boolean; defer_exec?: boolean },
  approvedBatchHash: string,
  bounds: { aggregate_max_total_cost?: number; max_intent_count?: number } = {},
  config: PolymarketConfig = getConfig(),
): Promise<BatchSubmissionResult> {
  // 1. Length 1..15 enforced by schema.
  // 2. Build a per-intent createOrderPreview for each intent. Hash the joined preview list (stable JSON sort).
  //    Reject if approvedBatchHash !== freshBatchHash and bounds are not explicitly satisfied.
  // 3. ensureLiveOrderAllowed(config). Require all intents share execution_mode === "live".
  // 4. Sync balance/allowance once (collateral; conditional only if any intent is SELL — pick the first SELL token).
  // 5. signOrder() each intent (LIMIT or MARKET). Collect SignedOrder + OrderType pairs.
  // 6. clobAuthSdkCall("postOrders", c => c.postOrders(args, post_only, defer_exec)).
  // 7. Walk the batch response array (1:1 with input intents). For each entry, run applyOrderResponseError.
  // 8. Return { batch_hash, intents: [{ preview, response, error? }], aggregate: { submitted_count, failed_count } }.
}
```

Helpers to reuse from Plan 01:

- `validateParsedOrderIntent`, `tickSizeFor`, `readTickSize`, `readNegRisk`, `readOrderBook`.
- `hashPreview` for the batch hash. Use `stableJson({ intents: previews.map(p => p.preview_hash) })` to compose deterministically.
- `applyOrderResponseError` for the success/false→error envelope.
- `ensureLiveOrderAllowed`.

Do **not** introduce a new approval bound type. Reuse the existing `ApprovalBounds` shape and add `aggregate_max_total_cost?: number` as an optional new field.

### 4.3 MCP tools (`apps/polymarket-mcp/src/tools/clob/execution.ts`)

Add three new tool registrations. Use the existing `requestApproval` / `acceptedContent` / `nonExecuted` helpers as templates.

- `sign_order` — `readOnlyHint: true`. Calls `signOrder(parsed, config)`. Returns the `SignedOrderResult` envelope. No approval gate.
- `post_signed_order_after_approval` — `destructiveHint: true`. Same approval pattern as `submit_order_after_approval`. Required confirmation phrase: `"APPROVE POST"`. The preview shown to the user inside the elicitation message must include `signed_order.maker`, `signed_order.signer`, `order_type`, `post_only`, `defer_exec`, and the order's `builder` field (sanity-check builder attribution before posting).
- `cursor_post_signed_order` — `destructiveHint: true`. Cursor variant for clients that don't support elicitation. Same env gating as `cursor_submit_order` (`POLYMARKET_EXECUTION_MODE` enabled, `LIVE_TRADING_ENABLED=true`). The Cursor calling agent must pre-confirm in chat.
- `submit_batch_orders_after_approval` — `destructiveHint: true`. Required confirmation phrase: `"APPROVE BATCH"`. Approval form must accept `expected_count` and `aggregate_max_total_cost` as bounds (in addition to the existing `notes` field).
- `cursor_submit_batch_orders` — `destructiveHint: true`. Same as Cursor variant rules above.

Do not register a `cursor_sign_order` — read-only tools don't need a Cursor variant.

Wire these in `apps/polymarket-mcp/src/tools/register.ts` is **not** required (`registerClobExecutionTools` already exists; just add to its body).

### 4.4 Tests

Extend `packages/polymarket-client/src/clob-execution.test.ts`:

- `signOrder` happy path: mock `clobAuthSdkCall` to return a fake SignedOrder; assert the SDK was called with the right `tickSize` / `negRisk` and that the response carries `builder_code` from config.
- `signOrder` MARKET BUY: assert `amount` is forwarded, `size` is not.
- `postSignedOrder`: dry-run path returns a skeleton; live path requires `LIVE_TRADING_ENABLED=true`.
- `postSignedOrder` `success: false` path: structured `error.details.code` populated (reuses Plan 01 mapper).
- `submitBatchOrdersAfterApprovalCore`:
  - 16 intents → schema rejection.
  - 3 intents, all happy: `aggregate.submitted_count === 3`.
  - 3 intents, middle one returns `success:false` `FOK_ORDER_NOT_FILLED_ERROR`: only that entry has `error`, others succeed.
  - Stale batch hash without bounds → rejected.
  - Stale batch hash with `aggregate_max_total_cost` covering the fresh preview → accepted.

---

## 5. Step 5 — Builder surface

### 5.1 Schemas (`packages/polymarket-schemas/src/index.ts`)

```ts
export const getBuilderTradesInputSchema = z.object({
  market: conditionIdSchema.optional(),
  asset_id: tokenIdSchema.optional(),
  before: z.string().optional(),               // unix seconds as string per SDK convention
  after: z.string().optional(),
  next_cursor: z.string().optional(),
}).strict();

export const builderTradeSchema = z.object({
  id: z.string(),
  tradeType: z.string(),
  takerOrderHash: z.string(),
  builder: z.string(),
  market: z.string(),
  assetId: z.string(),
  side: z.string(),
  size: z.string(),
  sizeUsdc: z.string(),
  price: z.string(),
  status: z.string(),
  outcome: z.string(),
  outcomeIndex: z.number().int(),
  owner: z.string(),
  maker: z.string(),
  transactionHash: z.string(),
  matchTime: z.string(),
  bucketIndex: z.number().int(),
  fee: z.string(),
  feeUsdc: z.string(),
  err_msg: z.string().nullable().optional(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
}).passthrough();

export const builderTradesPageSchema = z.object({
  trades: z.array(builderTradeSchema),
  next_cursor: z.string().optional(),
  observed_at: z.string(),
}).passthrough();

export const builderFeeRatesSchema = z.record(
  z.string(),
  z.object({ maker: z.number(), taker: z.number() }),
);

export const builderStatusSchema = z.object({
  has_builder_code: z.boolean(),
  builder_code_fingerprint: z.string().optional(),  // first 8 + "..." + last 8 chars; never the full code in agent output
  has_builder_api_credentials: z.boolean(),
  signature_type: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  funder_address_present: z.boolean(),
  observed_at: z.string(),
});
```

Add `z.input`/`z.infer` exports.

### 5.2 Client surface — new file `packages/polymarket-client/src/surfaces/clob/builder.ts`

Mirror `account.ts` style. Functions:

```ts
export async function getBuilderTrades(
  input: GetBuilderTradesInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<BuilderTradesPage> {
  // 1. require config.hasBuilderCode; if missing, throw PolymarketApiError type=unauthenticated, retryable=false,
  //    details={ missing: ["POLYMARKET_BUILDER_CODE"] }.
  // 2. clobAuthSdkCall("getBuilderTrades", c => c.getBuilderTrades({ builder_code: config.builderCode, ...filters }, next_cursor))
  // 3. Normalize via builderTradesPageSchema.parse + observed_at.
}

export async function getBuilderFeeRates(config: PolymarketConfig = getConfig()): Promise<BuilderFeeRates> {
  // SDK exposes builderFeeRates as an in-memory cache populated by ensureBuilderFeeRateCached.
  // To force a populate, call calculateMarketPrice on a known token (or, better, expose
  // BuilderFeeRates only for codes already present — never call out for this).
  // Simplest correct behaviour: return a plain object reflecting client.builderFeeRates after
  // making one cheap getOrderBook on a config-provided "doctor token" if needed. Skip the
  // remote populate in the first iteration; just return whatever is cached, with an
  // observed_at + builder_code_present flag.
}

export async function getBuilderStatus(config: PolymarketConfig = getConfig()): Promise<BuilderStatus> {
  // Pure config snapshot. No network calls. Fingerprint = config.builderCode.slice(0,10) + "..." + config.builderCode.slice(-8) when present.
}

export async function createBuilderApiKey(config: PolymarketConfig = getConfig()): Promise<{ key_fingerprint: string; observed_at: string }> {
  // Gated by config.builderKeyOpsEnabled (see config addition below). Throws permission_error otherwise.
  // Returns ONLY a fingerprint of the new key, never the secret/passphrase. Mirrors
  // tools/polymarket-auth-setup behaviour for derive_api_credentials.
}

export async function getBuilderApiKeys(config: PolymarketConfig = getConfig()): Promise<{ keys: Array<{ key_fingerprint: string; createdAt?: string; revokedAt?: string }>; observed_at: string }> {
  // Gated by config.builderKeyOpsEnabled. Read-only listing (also redacts to fingerprint).
}

export async function revokeBuilderApiKey(config: PolymarketConfig = getConfig()): Promise<{ revoked: true; observed_at: string }> {
  // Gated by config.builderKeyOpsEnabled. Destructive.
}
```

Config addition (small, in `packages/polymarket-config/src/index.ts`): add env flag `BUILDER_KEY_OPS_ENABLED` reusing `envFlagSchema` (default false). Surface as `builderKeyOpsEnabled: boolean` on `PolymarketConfig`. Update `.env.example` with `BUILDER_KEY_OPS_ENABLED=false`.

Read-only helpers that fit nicely here too — add at the bottom of `surfaces/clob/execution.ts` (not in `builder.ts`, since they relate to scoring/pricing, not attribution):

```ts
export async function isOrderScoring(input: { order_id: string }, config: PolymarketConfig = getConfig()): Promise<{ scoring: boolean }> { ... }
export async function areOrdersScoring(input: { order_ids: string[] }, config: PolymarketConfig = getConfig()): Promise<{ scoring: Record<string, boolean> }> { ... }
export async function calculateMarketPrice(input: { token_id: string; side: "BUY" | "SELL"; amount: number; order_type?: "FOK" | "FAK" }, config: PolymarketConfig = getConfig()): Promise<{ price: number; observed_at: string }> { ... }
```

All three are simple `clobAuthSdkCall` wrappers — `isOrderScoring` and `areOrdersScoring` need authentication; `calculateMarketPrice` does not (use `clobSdkCall`). Schemas: `isOrderScoringInputSchema`, `areOrdersScoringInputSchema`, `calculateMarketPriceInputSchema`.

### 5.3 Index exports

`packages/polymarket-client/src/index.ts`: add `export * from "./surfaces/clob/builder.js";`.

### 5.4 MCP tools — new file `apps/polymarket-mcp/src/tools/clob/builder.ts`

Mirror style from `account.ts`. Tools:

- `get_builder_status` — read-only, no network. Always safe.
- `get_builder_trades` — read-only. Requires `POLYMARKET_BUILDER_CODE`.
- `get_builder_fee_rates` — read-only. Returns whatever's cached.
- `create_builder_api_key` — destructive. Approval gate (`APPROVE BUILDER KEY CREATE`). Cursor variant `cursor_create_builder_api_key`. Both gated by `BUILDER_KEY_OPS_ENABLED=true`.
- `get_builder_api_keys` — read-only listing. Gated by `BUILDER_KEY_OPS_ENABLED=true` (because exposing the list of active keys is sensitive even though we redact secrets).
- `revoke_builder_api_key` — destructive. Approval gate (`APPROVE BUILDER KEY REVOKE`). Cursor variant `cursor_revoke_builder_api_key`. Both gated by `BUILDER_KEY_OPS_ENABLED=true`.

Add to execution registration (or a new `registerClobScoringTools` if it gets too large):

- `is_order_scoring` — read-only.
- `are_orders_scoring` — read-only.
- `calculate_market_price` — read-only.

Wire `registerClobBuilderTools` and (if separated) `registerClobScoringTools` into `apps/polymarket-mcp/src/tools/register.ts`.

### 5.5 Doctor coverage (additive)

`packages/polymarket-client/src/doctor/clob-auth.ts`: extend with two new lightweight, opt-in checks:

- `builder_code_present` — pure config flag.
- `builder_trades_reachable` — runs `getBuilderTrades({})` with the smallest possible cursor; only attempts when `config.hasBuilderCode && config.hasApiCredentials`. Result: `{ ok, sample_count, message }`. Don't fail the overall doctor on missing builder code — emit a warning instead.

Do not add a doctor check that calls `createBuilderApiKey` / `revokeBuilderApiKey`. Those are destructive.

### 5.6 Tests

New file `packages/polymarket-client/src/clob-builder.test.ts`:

- `getBuilderStatus` reflects config (has_builder_code true/false, fingerprint format, signature_type=3 with deposit wallet set).
- `getBuilderTrades` throws `unauthenticated` when builder code absent.
- `getBuilderTrades` happy path: mock `clobAuthSdkCall`, assert `builder_code` query param equals config builder code.
- `createBuilderApiKey` throws `permission_error` when `BUILDER_KEY_OPS_ENABLED=false`.
- `createBuilderApiKey` happy path: mock returns full creds; assert the function returns only a fingerprint.

Extend `clob-execution.test.ts`:

- `calculateMarketPrice` round-trips inputs to the SDK call.
- `areOrdersScoring` returns the SDK record verbatim.

---

## 6. Step 6 — Tightening, MCP wiring, and end-to-end smoke

### 6.1 Register everything

`apps/polymarket-mcp/src/tools/register.ts` final shape (order matters only for log tidiness, not correctness):

```ts
registerHealthTools(server);
registerGammaSearchTools(server);
registerGammaEventTools(server);
registerGammaMarketTools(server);
registerDataProfileTools(server);
registerClobMarketTools(server);
registerClobPublicMarketDataTools(server);
registerClobAccountTools(server);
registerClobExecutionTools(server);     // now includes sign/post/batch + scoring/calculator
registerClobBuilderTools(server);       // NEW
```

### 6.2 Update `.env.example`

Append (Plan 01 already added the builder vars):

```
BUILDER_KEY_OPS_ENABLED=false
```

### 6.3 Cursor-variant matrix

After Plan 02 ships, the destructive-tool matrix should look like this:

| Concern | Elicitation tool | Cursor tool | Required env flag |
|---|---|---|---|
| Single order submit | `submit_order_after_approval` | `cursor_submit_order` | `LIVE_TRADING_ENABLED=true` |
| Single order cancel | `cancel_order_after_approval` | `cursor_cancel_order` | `LIVE_CANCEL_ENABLED=true` |
| Two-step post | `post_signed_order_after_approval` | `cursor_post_signed_order` | `LIVE_TRADING_ENABLED=true` |
| Batch submit | `submit_batch_orders_after_approval` | `cursor_submit_batch_orders` | `LIVE_TRADING_ENABLED=true` |
| Builder API key create | `create_builder_api_key` | `cursor_create_builder_api_key` | `BUILDER_KEY_OPS_ENABLED=true` |
| Builder API key revoke | `revoke_builder_api_key` | `cursor_revoke_builder_api_key` | `BUILDER_KEY_OPS_ENABLED=true` |

`cancel_scope=all` continues to additionally require `ALLOW_CANCEL_ALL=true` per the existing rule in `surfaces/clob/execution.ts`.

### 6.4 Smoke test (manual, optional)

With mock SDK fixtures only — no live network:

1. `pnpm --filter polymarket-mcp build && pnpm --filter polymarket-mcp test`.
2. Run the MCP server in mock mode (existing `POLYMARKET_EXECUTION_MODE=mock` plumbing). List tools and confirm the new ones appear. Spot-check one read-only call (`get_builder_status`).
3. Confirm `pnpm --filter polymarket-client doctor` — if a doctor CLI exists at `tools/polymarket-doctor` — emits `builder_code_present` and the optional `builder_trades_reachable` line (the latter is skipped without live creds).

---

## 7. Acceptance criteria

The branch is ready when all of the following are true:

- [ ] `pnpm --filter polymarket-config typecheck && build` pass.
- [ ] `pnpm --filter polymarket-schemas typecheck && build` pass.
- [ ] `pnpm --filter polymarket-client typecheck && build && test` pass; `clob-builder.test.ts` exists; `clob-execution.test.ts` covers the new sign/post/batch paths.
- [ ] `pnpm --filter polymarket-mcp typecheck && build` pass.
- [ ] `apps/polymarket-mcp/src/tools/clob/builder.ts` exists and is wired into `register.ts`.
- [ ] `packages/polymarket-client/src/surfaces/clob/builder.ts` exists and is exported from `src/index.ts`.
- [ ] No new `new ClobClient(...)` calls anywhere outside `surfaces/clob/sdk.ts`. Verify with `rg -n 'new ClobClient' packages apps`.
- [ ] No code in this plan touches `maker`, `signer`, `signatureType`, or `signature` fields on order objects. Verify with `rg -n '\\.(maker|signer|signatureType|signature)\\s*=' packages apps` returning no matches inside our code (matches inside `node_modules` are fine).
- [ ] Every destructive new tool has both an elicitation variant and a Cursor variant, and both check the same env flag table from §6.3.
- [ ] `getBuilderTrades` is called with `builder_code` from `config.builderCode` (not from input). Verify with `rg -n 'getBuilderTrades' packages`.
- [ ] `BUILDER_KEY_OPS_ENABLED=false` blocks `createBuilderApiKey` / `getBuilderApiKeys` / `revokeBuilderApiKey` end-to-end (covered by client-level test).
- [ ] Builder code from Plan 01 is still attached to live orders. Add one test that constructs an authenticated client mock and asserts `BuilderConfig.builderCode` is forwarded — pin this contract so future refactors can't drop it.
- [ ] Deposit-wallet sanity test from Plan 01 (`defaults deposit-wallet configs to POLY_1271 signature type`) still passes unchanged.

---

## 8. Sequencing within this plan

1. Step 4 schemas + client primitives (`signOrder`, `postSignedOrder`). Tests first.
2. Step 4 batch core (`submitBatchOrdersAfterApprovalCore`). Tests next.
3. Step 4 MCP tools (sign / post / batch + Cursor variants).
4. Step 5 schemas + `surfaces/clob/builder.ts` + scoring/calculator helpers in `execution.ts`.
5. Step 5 MCP tools (`builder.ts`) and doctor extensions.
6. Step 6 — final wiring, `.env.example` flag, smoke test, acceptance checks.

If anything in this plan creates pressure to "just slightly rearrange" the deposit-wallet auth flow or the existing approval-gated submit/cancel pattern, stop and confirm with the user — those are intentional fixed points.

After Plan 02 ships, the order surface is feature-complete enough to feed into the deep-research / probability-model phase that the parent strategy calls for.
