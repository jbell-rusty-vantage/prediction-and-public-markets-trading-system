---
type: Verification Report
title: Local run and credential verification, 2026-11-27
description: Read-only run of the Polymarket MCP server and the Kalshi client with live credentials, no orders placed. Records what works, what is broken and the next blockers.
tags: [report, verification, polymarket, kalshi, read-only]
status: stable
date: 2026-11-27
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
verified:
  - { by: process:claude-code-live-check, at: 2026-11-27T21:10:00Z }
stale_after: 2026-12-11T00:00:00Z
---

# Goal served

Prove that both services can read the owner's accounts from this machine and that the documentation and agent skills match reality, without placing any order. Balances, addresses and positions are intentionally not recorded here because the repository is public.

# Method and guardrails

- `LIVE_TRADING_ENABLED=false` and `LIVE_CANCEL_ENABLED=false` set in the process for every Polymarket run (the local `.env` has `LIVE_TRADING_ENABLED=true`).
- Only GET-style tools were called. No submit, cancel, sign, derive or key-management tool was invoked. Kalshi used only `kalshi-read.cjs`, `balance.cjs` and offline tests. `ross-snapshot.cjs` and every `experiment.cjs --live` mode were not run.
- Servers were stopped afterward (port 3333 free).

# Results

| Check | Result |
| --- | --- |
| Polymarket install (`pnpm install --frozen-lockfile`) | pass |
| Doctor, Gamma (5 checks) | pass |
| Doctor, public CLOB (9 checks) | pass |
| Doctor, Data API | **fail: HTTP 410, "Data API v1 has been retired"**, migrate to `/v2/` |
| Doctor, CLOB auth | `geoblocked` short-circuit (location US/FL). Credentials presence confirmed, builder trades endpoint reachable |
| L2 credential proof (`auth-read-check.ts`: balance, allowances, open orders) | **pass.** API key, secret and passphrase authenticate. Collateral balance and allowances readable; one of four spender allowances is zero; no open orders |
| MCP server start, `/healthz`, tool list | pass, **64 tools** (README says 48) |
| MCP `health_check`, `search_polymarket`, `get_balance`, `get_user_orders`, `get_trades`, `get_public_profile` | pass |
| MCP `get_current_positions`, `get_total_position_value` | **fail: 410**. The other four v1 wallet tools share the base URL and are expected to fail (untested) |
| Data API v2 direct `GET /v2/positions?user=...` | pass, no auth required, new envelope `{data, pagination}` |
| Kalshi balance, positions, orders, markets, series reads | pass. Balance is split across exchange indexes 0 to 3 |
| Kalshi `node --test experiment.test.cjs` | 7 of 7 pass |
| research-services | not checked (out of scope by request) |

# Findings, in order of consequence

1. **Wallet analytics are down.** Positions, position value, closed positions, activity, user trades and markets-traded tools all depend on the retired Data API v1. Agents cannot "look at the account" through those tools until `packages/polymarket-client/src/surfaces/data` moves to `/v2`. Interim: call the v2 URL directly (documented in the polymarket-readonly skill).
2. **Location is geoblocked by Polymarket.** Reads work; the doctor and `validate_auth` cannot confirm credentials because they stop at the geoblock check. Added `pnpm polymarket:auth-read` to bypass that gate for GET reads only.
3. **Unsafe local default.** `.env` ships `LIVE_TRADING_ENABLED=true`. Recommend setting it to `false` and enabling per session.
4. **Docs drift fixed in this change.** Tool count, argument names (`q`, `address`, `user`) and the Kalshi positional-argument hazard are now documented; a named-argument read helper was added.
5. **Supabase** is not functional and will be replaced (see [research-services](../services/research-services.md)).

# Next blockers toward the draft's increment 1

1. Migrate the Polymarket Data API surface to v2 and re-run the doctor.
2. Confirm benchmark (BRTI) access and history depth on the Kalshi connection, required by the read-only vertical slice in the [system draft](../plans/prediction-market-system-draft.md).
3. Stand up a new Postgres for the records the draft needs, replacing the dead Supabase.
4. Decide where the future execution service runs, given the geoblock.

# Related

[Polymarket MCP](../services/polymarket-mcp.md) - [Kalshi client](../services/kalshi-client.md) - [Read-only policy](../safety/read-only-policy.md)
