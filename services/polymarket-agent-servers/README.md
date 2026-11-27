# polymarket-agent-servers

A **pnpm TypeScript monorepo** that exposes Polymarket’s APIs as an **[MCP](https://modelcontextprotocol.io/) server** for agents and other MCP-capable clients. Shared libraries handle configuration, schemas, and HTTP clients; the MCP app maps those primitives to tools.

**Status:** active development. The MCP surface is usable today (**48 tools** registered). The broader vision is an agentic trading stack spanning prediction markets (Polymarket and others), public equities and other financial surfaces later, plus a dashboard for trades and research—that trajectory is not fully represented in this repo yet.

---

## What exists today

| Area | Role |
|------|------|
| [`packages/polymarket-config`](packages/polymarket-config) | Environment loading and validation (Zod). |
| [`packages/polymarket-schemas`](packages/polymarket-schemas) | Shared input/output schemas and inferred types. |
| [`packages/polymarket-client`](packages/polymarket-client) | Polymarket API client primitives, transport, normalization, and doctor-style checks. |
| [`tools/polymarket-doctor`](tools/polymarket-doctor) | CLI that runs health-oriented checks against configured endpoints. |
| [`tools/polymarket-auth-setup`](tools/polymarket-auth-setup) | Helper workflow for auth-related setup (`pnpm polymarket:auth`). |
| [`apps/polymarket-mcp`](apps/polymarket-mcp) | **Streamable HTTP MCP server** (Express + MCP SDK): tool registration and responses. |

Design intent for this workspace is **strategy-neutral**: MCP tools expose API primitives (discovery, market data, account reads, guarded execution helpers)—not autonomous strategies, dashboards, or persistence. See [`.cursor/rules/polymarket-api-organization.mdc`](.cursor/rules/polymarket-api-organization.mdc) for package boundaries and how to add new surfaces.

### MCP tool groups (48 tools)

Registration is centralized in [`apps/polymarket-mcp/src/tools/register.ts`](apps/polymarket-mcp/src/tools/register.ts).

- **Health** — connectivity-style checks (`health_check`).
- **Gamma (discovery)** — search, events, markets (`search_polymarket`, `list_events`, `get_event_by_id`, `get_event_by_slug`, `list_markets`, `get_market_by_id`, `get_market_by_slug`).
- **Data API (profile)** — public profile and activity helpers (`get_public_profile`, `get_current_positions`, `get_closed_positions`, `get_user_activity`, `get_total_position_value`, `get_trades_for_user_or_markets`, `get_total_markets_traded`).
- **CLOB — markets** — token lookup (`get_market_by_token`).
- **CLOB — public market data** — books, prices, spreads, history, metadata (`get_server_time`, `get_order_book`, `get_order_books`, `get_market_price`, `get_market_prices`, `get_midpoint_price`, `get_midpoint_prices`, `get_spread`, `get_spreads`, `get_last_trade_price`, `get_last_trade_prices`, `get_prices_history`, `get_fee_rate`, `get_tick_size`, `get_clob_market_info`).
- **CLOB — account** — auth validation, credentials derivation, orders, trades, heartbeat, balance, allowances (`validate_auth`, `derive_api_credentials`, `get_user_orders`, `get_single_order`, `get_trades`, `send_heartbeat`, `get_balance`, `get_allowances`).
- **CLOB — execution** — validation and previews, estimates, and live submit/cancel paths (`validate_order_intent`, `create_order_preview`, `estimate_limit_fill`, `estimate_market_fill`, `build_cancel_preview`, `submit_order_after_approval`, `cancel_order_after_approval`, **`cursor_submit_order`**, **`cursor_cancel_order`**).

Live execution is gated by environment flags (see below). Preview and read-only tools work without posting orders.

---

## Quick start

**Requirements:** Node.js compatible with the repo’s TypeScript toolchain, **pnpm** (see root `packageManager` in [`package.json`](package.json)).

```bash
pnpm install
cp .env.example .env
# Edit .env with real values for the surfaces you need.

pnpm polymarket:doctor   # optional: sanity checks
pnpm dev:mcp             # starts the MCP HTTP server
```

Default bind: **`http://127.0.0.1:3333`** — MCP endpoint **`/mcp`**, plus **`/healthz`** for a simple JSON probe ([`apps/polymarket-mcp/src/server/http.ts`](apps/polymarket-mcp/src/server/http.ts)).

### Wire up Cursor (Streamable HTTP)

With `pnpm dev:mcp` running, add something like this to your Cursor MCP config:

```json
{
  "polymarket": {
    "type": "streamable-http",
    "url": "http://127.0.0.1:3333/mcp"
  }
}
```

### Cursor and live orders / cancels

Tools such as `submit_order_after_approval` and `cancel_order_after_approval` rely on **MCP elicitation** (interactive approval in the client). **Cursor does not support elicitation in this setup today**, so those paths will fail at runtime with an “elicitation unsupported” style error.

For Cursor, use the dedicated tools instead:

- **`cursor_submit_order`** — live submit without elicitation; you must confirm intent explicitly in the chat before the model calls the tool.
- **`cursor_cancel_order`** — live cancel without elicitation; same expectation for explicit confirmation.

Both still enforce server-side validation, previews/re-checks, and environment gates (`POLYMARKET_EXECUTION_MODE`, `LIVE_TRADING_ENABLED`, `LIVE_CANCEL_ENABLED`, etc.—see `.env.example`).

---

## Configuration

Copy [`.env.example`](.env.example) to `.env` and set variables for Gamma, CLOB, Data API, chain/RPC, signer addresses, builder/relayer credentials where applicable, and MCP host/port.

**Execution modes:** mock/disabled settings are safer defaults for exploration. Enable live trading and cancellation only when you understand the risks and have validated credentials and balances.

Never commit real private keys or API secrets.

---

## Polymarket account reality check (API users)

For **actual** order posting and cancellation to succeed, typically **all** of the following matter:

- A **valid MetaMask (or compatible) private key** and consistent **Polymarket-related addresses** in config.
- You are **not geoblocked** for Polymarket access from your environment.
- Account history aligned with API expectations: e.g. onboarding with a **secret phrase** and **not** relying on an email **Magic Link** flow that conflicts with API signing paths.

Polymarket is evolving onboarding for **new API users** around **deposit wallets** (signature types, relayer flows). Read the official guide before assuming proxy/Safe semantics:

**[Deposit wallet migration — Polymarket docs](https://docs.polymarket.com/trading/deposit-wallet-migration)**

An authoritative troubleshooting guide for this repo is planned separately.

---

## Scripts (root)

| Script | Purpose |
|--------|---------|
| `pnpm dev:mcp` | Run the Polymarket MCP dev server. |
| `pnpm polymarket:doctor` | Run doctor checks via `polymarket-doctor`. |
| `pnpm polymarket:auth` | Auth setup helper (`polymarket-auth-setup`). |
| `pnpm build` / `pnpm typecheck` / `pnpm test` | Workspace builds, types, tests. |

---

## Roadmap (high level)

- Expand and harden MCP tools and client coverage for Polymarket.
- Additional prediction-market venues and public-market data surfaces.
- Agent orchestration, research workflows, and a **trade/research dashboard** (outside the strategy-neutral MCP primitive layer described above).

Contributions and issue reports should respect the layering in [`.cursor/rules/polymarket-api-organization.mdc`](.cursor/rules/polymarket-api-organization.mdc): schemas → client → MCP tools, with normalized responses and explicit approvals for anything that moves funds or posts risk.
