---
name: polymarket-readonly
description: Read-only access to Polymarket through the local polymarket-agent-servers MCP server and scripts. Use to search markets and events, get prices, order books and history, read the owner's balance, allowances, open orders and trades, view wallet positions, and prove API credentials, without placing or cancelling orders.
---

# Hard rules

1. Never call submit, cancel, post-signed or builder-key tools. Forbidden list: `submit_order_after_approval`, `cancel_order_after_approval`, `post_signed_order_after_approval`, `submit_batch_orders_after_approval`, `cursor_submit_order`, `cursor_cancel_order`, `cursor_post_signed_order`, `cursor_submit_batch_orders`, `create_builder_api_key`, `cursor_create_builder_api_key`, `revoke_builder_api_key`, `cursor_revoke_builder_api_key`. Avoid `sign_order`, `derive_api_credentials`, `send_heartbeat`.
2. Always start things with trading disabled in the **process** environment (the local `.env` has `LIVE_TRADING_ENABLED=true`, and process variables win):
   ```bash
   LIVE_TRADING_ENABLED=false LIVE_CANCEL_ENABLED=false POLYMARKET_EXECUTION_MODE=manual
   ```
3. Never print `.env` values (`POLYMARKET_PRIVATE_KEY`, API secret and passphrase). Redact wallet addresses in shared output.

# Setup (run from `services/polymarket-agent-servers/`)

```bash
pnpm install --frozen-lockfile                       # first time
LIVE_TRADING_ENABLED=false LIVE_CANCEL_ENABLED=false pnpm polymarket:doctor
LIVE_TRADING_ENABLED=false LIVE_CANCEL_ENABLED=false pnpm polymarket:auth-read   # credential proof
LIVE_TRADING_ENABLED=false LIVE_CANCEL_ENABLED=false pnpm dev:mcp &              # http://127.0.0.1:3333/mcp
curl -s http://127.0.0.1:3333/healthz                # {"ok":true}
```

Stop the server when done (find the PID with `netstat -ano | grep :3333`). MCP client config: `{"type":"streamable-http","url":"http://127.0.0.1:3333/mcp"}`. From Node, use `@modelcontextprotocol/sdk` `Client` with `StreamableHTTPClientTransport` (run the script from `apps/polymarket-mcp` so the package resolves).

# Known state (2026-11-27)

- Working: Gamma discovery, public CLOB data, authenticated CLOB GET reads, public profile.
- **Broken (HTTP 410, Data API v1 retired):** `get_current_positions`, `get_closed_positions`, `get_user_activity`, `get_total_position_value`, `get_trades_for_user_or_markets`, `get_total_markets_traded`. Use the v2 workaround below.
- Location is geoblocked: `validate_auth` returns `geoblocked` and does not test credentials. Use `pnpm polymarket:auth-read` (balance, allowances, open orders, GET only).

# Tools and argument names (inconsistent, copy exactly)

| Goal | Tool and key arguments |
| --- | --- |
| Find markets | `search_polymarket {q, limit_per_type}` (not `query`), `list_markets {active, closed, tag_id, slug, order, ascending, limit}`, `list_events`, `get_market_by_slug {slug}`, `get_event_by_slug {slug}` |
| Map token to market | `get_market_by_token {token_id}`, `get_clob_market_info {condition_id}` |
| Price and book | `get_order_book {token_id}`, `get_midpoint_price {token_id}`, `get_spread {token_id}`, `get_market_price {token_id, side: BUY or SELL}`, `get_last_trade_price`, `get_tick_size`, `get_fee_rate` |
| Batch (max 25) | `get_order_books {books}`, `get_midpoint_prices {tokens}`, `get_spreads {tokens}`, `get_market_prices {prices}`, `get_last_trade_prices {tokens}` |
| History | `get_prices_history {market: <token_id>, interval or startTs/endTs, fidelity}` |
| Account (L2) | `get_balance {asset_type: COLLATERAL}`, `get_allowances`, `get_user_orders {first_page_only: true}`, `get_single_order {order_id}`, `get_trades {market, asset_id, after, before}` |
| Public wallet | `get_public_profile {address}` works. Others need `user` and are broken |
| Dry-run only | `estimate_limit_fill {token_id, side, price, size}`, `estimate_market_fill`, `validate_order_intent`, `create_order_preview`, `calculate_market_price`. These post nothing; do not follow them with a submit tool |

Concepts: an event contains markets; each binary market has two outcome **token IDs** (YES, NO) used for CLOB calls, and a **condition ID**. Prices are 0 to 1 dollars per share. Money in raw balance fields is in 6-decimal units (for example 1500000 = 1.50). Gamma `outcomes`, `outcomePrices` and `clobTokenIds` often arrive as JSON strings; parse them and keep them aligned by index.

# Standard research flow

1. `search_polymarket {q}` or `list_markets` to pick a market; record slug, condition ID and both token IDs.
2. `get_order_book` for the token you care about, plus `get_midpoint_price`, `get_spread`, `get_tick_size`, `get_fee_rate`. Compute executable cost from the book, not from last trade or midpoint.
3. `get_prices_history` (interval or time range) for context.
4. Optionally `estimate_limit_fill` to size slippage. Stop there.
5. Report: market question and resolution source, prices with timestamps, depth at the requested size, and what you could not verify.

# Looking at the account

```bash
# credentials and balances (GET only)
LIVE_TRADING_ENABLED=false pnpm polymarket:auth-read
# MCP: get_balance, get_allowances, get_user_orders {first_page_only:true}, get_trades {}
```

Holdings via Data API v2 (public data, no key, new envelope `{data, pagination:{next_cursor}}`, cursor-only paging, snake_case rows). Take the wallet from `POLYMARKET_DEPOSIT_WALLET_ADDRESS`:

```bash
W=$(grep -E '^POLYMARKET_DEPOSIT_WALLET_ADDRESS=' .env | head -1 | cut -d= -f2 | tr -d ' \r')
curl -s "https://data-api.polymarket.com/v2/positions?user=$W&limit=20"
```

Verified: `/v2/positions` (fields include `token_id`, `condition_id`, `current_size`, `avg_price`, `current_value`, `unrealized_pnl`, `status`, `title`, `slug`). Documented but not yet tested here: `/v2/trades`, `/v2/activity`, `/v2/activity/combos`. Read `https://docs.polymarket.com/api-reference/data-api/overview.md` for the rest. Do not paste the user's positions or wallet into committed files.

# Fixing the Data API (when asked)

Update `packages/polymarket-client/src/surfaces/data/*` and `normalizers/profile-data.ts` to `POLYMARKET_DATA_BASE_URL=https://data-api.polymarket.com/v2` semantics, unwrap `data`, replace offset with `cursor`, adjust Zod schemas in `packages/polymarket-schemas`, then run `pnpm test`, `pnpm typecheck` and the doctor. Change the doctor's Data API health probe (it hits the host root, which 404s or 410s).

# Failure modes

| Symptom | Meaning |
| --- | --- |
| `failed with 410` on data-api | v1 retired, use v2 |
| `status: geoblocked` | location block, auth tools short-circuit; use `auth-read` |
| `Input validation error ... Unrecognized key` | wrong argument name; check table above |
| `elicitation unsupported` | approval-gated write tool; do not use |
| 429 or timeouts | the client rate limits per group; retry later, do not loop |
