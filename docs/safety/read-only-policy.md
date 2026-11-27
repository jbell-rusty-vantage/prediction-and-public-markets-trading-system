---
type: Policy
title: Read-only operating policy for agents
description: What an agent may and may not call on Polymarket and Kalshi unless the owner gives an explicit, in-session instruction to trade.
tags: [policy, safety, read-only, polymarket, kalshi]
status: stable
policy_version: 1
effective: 2026-11-27
owner: human:john-bell
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
---

# Rule

Agents inspect, research and analyze. They do **not** place, amend, cancel or sign-for-posting orders, move funds, or create or revoke keys. Approval for trading in an earlier session does not carry over. Selecting a market grants no order authority (see [system draft](../plans/prediction-market-system-draft.md)).

# Polymarket

- Start the server and every script with `LIVE_TRADING_ENABLED=false` and `LIVE_CANCEL_ENABLED=false` in the process environment. The local `.env` currently sets `LIVE_TRADING_ENABLED=true`; the process override wins.
- Allowed: Gamma discovery, public CLOB market data, authenticated CLOB **GET** reads (balance, allowances, open orders, trades), public profile, Data API v2 reads, dry-run helpers.
- Forbidden: every `*_after_approval` tool, every `cursor_*` execution tool, builder key create or revoke. Avoid `sign_order`, `derive_api_credentials`, `send_heartbeat` unless the task needs them. Full list in [Polymarket MCP](../services/polymarket-mcp.md).
- Account is geoblocked from the current location. Do not attempt to circumvent it.

# Kalshi

- Use `kalshi-read.cjs`. It imports no create, amend, cancel or transfer method.
- Do not run `experiment.cjs` with `--live`, `--fill-test`, `--partial-expire`, `--partial-cancel`, `--depth`, or `--live --reconcile`. Never touch `.private-evidence/` (especially `ledger.json` and `run.lock`).
- Do not call `OrdersApi.create*/cancel*/amend*/decrease*/batch*`, `PortfolioApi` transfer or subaccount mutators.

# Secrets and privacy

- Never print or commit `.env`, private keys, API secrets, `.archive.env`, `.private-evidence/`, `private/purchases.csv`.
- This repository is **public**. Documentation must not contain balances, wallet addresses, order or fill IDs, or positions. Evidence shared externally uses the aliased exports.

# When the owner does want a trade

Stop and require an explicit instruction in the current session naming venue, market, side, size, limit and the intent to execute, then use the venue's own approval path (MCP elicitation or the Cursor confirmation tools; Kalshi through a reviewed script that honors its ledger). The agent does not decide to trade.
