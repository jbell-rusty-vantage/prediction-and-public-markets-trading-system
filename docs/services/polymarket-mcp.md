---
type: Service
title: Polymarket agent servers (MCP)
description: pnpm TypeScript monorepo exposing Polymarket Gamma, Data, CLOB and relayer APIs as a streamable-HTTP MCP server with 64 tools. Read paths verified 2026-11-27; Data API v1 tools are broken.
resource: ../../services/polymarket-agent-servers
tags: [service, polymarket, mcp, typescript, clob, gamma, data-api]
status: stable
service_state: running locally; reads verified; Data API tools need migration to v2
language: typescript
runtime: node 24, pnpm 10
endpoint: http://127.0.0.1:3333/mcp
health: http://127.0.0.1:3333/healthz
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
verified:
  - { by: process:claude-code-live-check, at: 2026-11-27T21:00:00Z }
stale_after: 2026-12-27T00:00:00Z
sources:
  - id: readme
    resource: ../../services/polymarket-agent-servers/README.md
    title: Service README (says 48 tools; the server registers 64)
  - id: register
    resource: ../../services/polymarket-agent-servers/apps/polymarket-mcp/src/tools/register.ts
    title: Tool registration
---

# Layout

| Path | Role |
| --- | --- |
| `packages/polymarket-config` | Env loading and validation (Zod) |
| `packages/polymarket-schemas` | Input and output schemas |
| `packages/polymarket-client` | HTTP and SDK clients, normalizers, doctor checks, realtime websocket managers |
| `apps/polymarket-mcp` | Express plus MCP SDK server, tool registration |
| `tools/polymarket-doctor` | `pnpm polymarket:doctor` health checks and `auth-read-check.ts` (read-only credential proof) |
| `tools/polymarket-auth-setup` | Credential derivation helper |

# Run it safely

```powershell
cd services/polymarket-agent-servers
pnpm install --frozen-lockfile
$env:LIVE_TRADING_ENABLED = "false"; $env:LIVE_CANCEL_ENABLED = "false"   # always, see safety policy
pnpm polymarket:doctor                                   # public checks (+ geoblock-gated auth)
pnpm polymarket:auth-read                                # proves L2 credentials with GET-only calls
pnpm dev:mcp                                             # MCP on 127.0.0.1:3333/mcp
```

Process environment variables win over `.env` (dotenv does not override), which is why the exports above neutralize `LIVE_TRADING_ENABLED=true` in the local `.env`. Never edit order-related flags to `true` for analysis work. See [read-only policy](../safety/read-only-policy.md).

# Configuration (names only)

`POLYMARKET_PRIVATE_KEY`, `POLYMARKET_API_KEY`, `POLYMARKET_API_SECRET`, `POLYMARKET_API_PASSPHRASE`, `POLYMARKET_SIGNER_ADDRESS`, `POLYMARKET_DEPOSIT_WALLET_ADDRESS`, `POLYMARKET_CLOB_BASE_URL`, `POLYMARKET_CHAIN_ID` (137), `POLYMARKET_RPC_URL`, `POLYMARKET_EXECUTION_MODE` (`manual`), `LIVE_TRADING_ENABLED`, `LIVE_CANCEL_ENABLED`, builder keys (`POLYMARKET_BUILDER_*`, `BUILDER_KEY_OPS_ENABLED`), `OPENAI_API_KEY`, `TAVILY_API_KEY`. Signature type 3 (deposit wallet). Optional override `POLYMARKET_DATA_BASE_URL`.

# Tool catalog (64 registered)

| Group | Tools | Safe for read-only work |
| --- | --- | --- |
| Discovery (Gamma) | `search_polymarket(q)`, `list_events`, `get_event_by_id`, `get_event_by_slug`, `list_markets`, `get_market_by_id`, `get_market_by_slug`, `get_market_by_token` | yes, verified |
| Public market data (CLOB) | `get_order_book(s)`, `get_market_price(s)`, `get_midpoint_price(s)`, `get_spread(s)`, `get_last_trade_price(s)`, `get_prices_history`, `get_fee_rate`, `get_tick_size`, `get_clob_market_info`, `get_server_time`, `calculate_market_price` | yes, verified by doctor |
| Account reads (CLOB, L2 auth) | `get_balance`, `get_allowances`, `get_user_orders`, `get_single_order`, `get_trades`, `validate_auth` | yes, verified. `validate_auth` short-circuits on geoblock |
| Profile (Data API) | `get_public_profile(address)` | yes, verified |
| Wallet analytics (Data API v1 paths) | `get_current_positions`, `get_closed_positions`, `get_user_activity`, `get_total_position_value`, `get_trades_for_user_or_markets`, `get_total_markets_traded` (all require an explicit wallet) | **broken, HTTP 410**. Use the v2 workaround below |
| Dry-run analysis | `validate_order_intent`, `create_order_preview`, `estimate_limit_fill`, `estimate_market_fill`, `build_cancel_preview`, `is_order_scoring`, `are_orders_scoring` | allowed: they post nothing. Do not feed results into a submit tool |
| Builder reads | `get_builder_status`, `get_builder_trades`, `get_builder_fee_rates`, `get_builder_api_keys` | yes |
| Avoid in analysis | `sign_order` (produces a signed order artifact, annotated read-only but usable for posting), `derive_api_credentials`, `send_heartbeat` | do not call without a reason |
| **Never call** | `submit_order_after_approval`, `cancel_order_after_approval`, `post_signed_order_after_approval`, `submit_batch_orders_after_approval`, `cursor_submit_order`, `cursor_cancel_order`, `cursor_post_signed_order`, `cursor_submit_batch_orders`, `create_builder_api_key`, `cursor_create_builder_api_key`, `revoke_builder_api_key`, `cursor_revoke_builder_api_key` | live writes |

Argument naming is inconsistent across tools. `search_polymarket` takes `q` (not `query`); `get_public_profile` takes `address`; the wallet analytics tools take `user`. Prices are 0 to 1. `get_order_books` takes `books`, price batches take `prices`, midpoints and spreads take `tokens`.

# Known issues (2026-11-27)

1. **Data API v1 retired.** `https://data-api.polymarket.com/positions` returns 410 with a pointer to `/v2/`. The doctor's `data` section fails for the same reason (it probes the host root). Fix: point `packages/polymarket-client/src/surfaces/data/*` and `normalizers/profile-data.ts` at `/v2`, adapt to the `{data, pagination}` envelope, snake_case rows and cursor-only pagination (`pagination.next_cursor`, no `offset`). Verified working with a direct call: `GET /v2/positions?user=<wallet>&limit=N`, no authentication.
2. **Geoblock.** `polymarket.com/api/geoblock` reports the development machine's location (US, FL) as blocked. Public reads and authenticated GET reads still work. `validate_auth` and the doctor stop at this check and report `status: geoblocked`, so they cannot prove credentials from here. Use `pnpm polymarket:auth-read`. Treat any order-related capability as unavailable from a blocked location.
3. **README drift.** README says 48 tools; the server registers 64 (added builder, scoring and signing tools).
4. **Local default is unsafe.** The local `.env` has `LIVE_TRADING_ENABLED=true`. The doctor and MCP server will honor that unless a process-level override is set.

# Credential state (2026-11-27)

L2 API credentials authenticate: balance, allowances and open-orders reads succeed. Builder attribution is configured and its trades endpoint is reachable. Values are deliberately not recorded in this repository.

# Realtime

`pnpm polymarket:realtime:market | user | rtds | sports` run websocket managers (market, user, RTDS, sports) in `packages/polymarket-client/src/polymarket-realtime`. They are scaffolding with ring buffers; not exercised in this verification.

# Related

[Read-only policy](../safety/read-only-policy.md) - [Verification report](../reports/verification-2026-11-27.md) - [System draft](../plans/prediction-market-system-draft.md)
