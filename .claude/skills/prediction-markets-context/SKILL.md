---
name: prediction-markets-context
description: Orientation for the prediction and public markets trading system (Polymarket MCP server, Kalshi client, research services). Use first whenever a task touches Polymarket, Kalshi, prediction markets, the Ross experiment, or the system design plans. Sets the no-trade rule and points to the right skill and doc.
---

# Read this first

This workspace analyzes prediction markets. **Agents do not trade.** No orders, cancels, amendments, transfers, key creation or signing-for-posting unless the owner gives an explicit instruction in the current session. Earlier approval does not carry over. Full rules: `docs/safety/read-only-policy.md`.

# Route the task

| Task | Use |
| --- | --- |
| Look at Polymarket markets, prices, books, history, or the account | skill `polymarket-readonly` |
| Look at Kalshi balance, positions, orders, fills, markets, books | skill `kalshi-readonly` |
| Understand the design, strategy, what to build next | `docs/plans/prediction-market-system-draft.md` (governing), then `docs/plans/event-compiler-architecture.md` (research and modeling depth) |
| Kalshi fee, 0.01 order size, fill-grouping evidence | `docs/plans/ross-kalshi-evidence-plan.md` |
| Status, known issues, blockers | `docs/reports/verification-2026-11-27.md` and `docs/services/*.md` |
| Equities notes, SEC filings | `services/research-services/EQUITIES.md` and `docs/services/research-services.md` |

Docs are an OKF bundle (`docs/index.md` lists everything; front matter carries type, status, sources, verification). Prefer the doc's `stale_after` and `verified` fields over memory; re-check live behavior if a doc is stale.

# Facts that prevent mistakes

- Layout: `services/polymarket-agent-servers/`, `services/kalshi-client/`, `services/research-services/`, plus `docs/` and `.claude/skills/` at the repository root.
- The system draft is Kalshi first, Polymarket second, behind a `VenueAdapter`. Nothing past scaffolding exists for missions, forecasts, proposals or the dashboard.
- Polymarket Data API v1 is retired (HTTP 410). Wallet analytics MCP tools fail until migrated; use the v2 workaround in `polymarket-readonly`.
- This machine's location is geoblocked by Polymarket (reads work). `validate_auth` therefore cannot prove credentials; use `pnpm polymarket:auth-read`.
- `polymarket-agent-servers/.env` has `LIVE_TRADING_ENABLED=true`. Always override with `false` in the process environment.
- Kalshi balances are per exchange index (0 to 3). `.private-evidence/ledger.json` must never be reset.
- The repository is public: never write balances, addresses, order IDs, positions or secrets into committed files. Never print `.env` values.

# Reporting to the owner

Lead with the outcome still needed and the next blocker, and say separately what is implemented, tested against live services, and only designed. Keep read-only evidence (what was called, what returned) so results can be re-run.
