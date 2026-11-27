# Handoff — Plan 01 Order Foundations

Branch: `feat/order-foundations`

This branch implements Plan 01 foundations for the Polymarket order roadmap: builder attribution config, typed order-error mapping, tighter order intent validation, and the heartbeat rotation carve-out. Plan 02 can build on these primitives without reworking the deposit-wallet auth path.

## Completed

- Added canonical builder env config in `packages/polymarket-config/src/index.ts`:
  - `POLYMARKET_BUILDER_CODE`
  - `POLYMARKET_BUILDER_API_KEY`
  - `POLYMARKET_BUILDER_SECRET`
  - `POLYMARKET_BUILDER_PASSPHRASE`
- Validates non-empty `POLYMARKET_BUILDER_CODE` as bytes32 hex and points invalid configs at `https://polymarket.com/settings?tab=builder`.
- Threads `{ builderCode }` into `createAuthenticatedClobClient` only. Public and L1 client constructors remain unchanged.
- Preserved deposit-wallet migration behavior:
  - deposit wallet still wins as `funderAddress`
  - `signatureType` still forces `3`
  - `updateBalanceAllowance` still flows through `clobAuthSdkCall`
  - no order object sets `maker` or `signer`
- Added typed Polymarket order-error mapping in `packages/polymarket-client/src/core/errors.ts`.
- Converts SDK `{ success: false, errorMsg }` order responses into `ExecutionToolResult.error` envelopes without throwing, while preserving `polymarket_response`.
- Tightened `orderIntentSchema`:
  - MARKET orders require `price`
  - MARKET orders require `amount`
  - MARKET orders reject `size`
  - GTD expirations must be more than `now + 60`
  - post-only remains rejected for FOK/FAK
- Updated execution code so MARKET SELL uses `amount` as shares and no longer falls back to `size`.
- Market fill previews now honor MARKET `price` as the worst-price slippage guard.
- Added GTD near-threshold warning in client-side validation for expirations within 90 seconds.
- Added heartbeat handling for rotated `heartbeat_id` returned in a 400 error body.
- Added offline auth status fields for builder visibility: `has_builder_code` and `builder_code_fingerprint`.
- Updated `.env.example` to remove `DRY_RUN` and keep canonical `POLYMARKET_BUILDER_*` names.

## Tests Added Or Updated

- `packages/polymarket-client/src/clob-auth.test.ts`
- `packages/polymarket-client/src/clob-sdk-builder.test.ts`
- `packages/polymarket-client/src/clob-error-mapping.test.ts`
- `packages/polymarket-client/src/clob-execution.test.ts`
- `packages/polymarket-client/src/clob-heartbeat.test.ts`

Coverage includes builder config parsing/constructor wiring, malformed builder code rejection, deposit-wallet plus builder-code interaction, all documented order error codes, MARKET/GTD/post-only schema tightening, market preview price guards, structured `success:false` order envelopes, retryable `MARKET_NOT_READY`, and heartbeat rotation.

## Verification Run

- `pnpm --filter polymarket-config typecheck`
- `pnpm --filter polymarket-config build`
- `pnpm --filter polymarket-schemas typecheck`
- `pnpm --filter polymarket-schemas build`
- `pnpm --filter polymarket-client typecheck`
- `pnpm --filter polymarket-client build`
- `pnpm --filter polymarket-client test`
- `pnpm --filter polymarket-mcp typecheck`
- `pnpm --filter polymarket-mcp build`
- `pnpm test` — 12 files, 101 tests passed
- `rg -n 'POLY_BUILDER_' .env.example` — no matches
- `rg -n 'maker:|signer:' packages/polymarket-client/src` — only SDK constructor signer fields, no order-object overrides

## Notes For Plan 02

- Builder API credentials are parsed and exposed in config but intentionally unused. Do not pass them to `ClobClient`; they are for relayer/builder-signing flows only.
- `builderConfig` is already present on authenticated `ClobClient`; Plan 02 order posting/signing paths should continue using existing SDK helper constructors.
- Reuse `mapPolymarketOrderErrorMsg` and the `success:false` post-processing behavior for any new `postOrder`, `postSignedOrder`, or `postOrders` submission path.
- MARKET order intents now use `amount` for both BUY and SELL. Do not reintroduce `size` as a MARKET intent alias.
- Plan 02 should keep the same strategy-neutral boundary: primitive execution/building tools only, no forecasting, persistence, autonomous strategy, or dashboard logic.
