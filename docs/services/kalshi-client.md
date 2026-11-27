---
type: Service
title: Kalshi client (slim scripts)
description: Small CommonJS scripts over the kalshi-typescript SDK 3.37.0. Not an MCP server. Holds the Ross live-evidence experiment and a read-only helper for balance, positions, orders, fills and market data.
resource: ../../services/kalshi-client
tags: [service, kalshi, scripts, node, sdk]
status: stable
service_state: reads verified; live experiment complete and frozen
language: javascript (CommonJS)
runtime: node 24
sdk: kalshi-typescript 3.37.0
api_base: https://external-api.kalshi.com/trade-api/v2
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
verified:
  - { by: process:claude-code-live-check, at: 2026-11-27T21:05:00Z }
stale_after: 2026-12-27T00:00:00Z
sources:
  - id: experiment
    resource: ../../services/kalshi-client/EXPERIMENT.md
    title: Experiment implementation notes
---

# Files

| File | Purpose | Writes? |
| --- | --- | --- |
| `kalshi-read.cjs` | **Read-only helper with named options.** Use this for all routine inspection | no |
| `balance.cjs` | Balance read | no |
| `experiment.cjs` | Ross experiment. Default mode is read-only; `--live`, `--fill-test`, `--partial-*` place real orders | **yes with flags** |
| `experiment.test.cjs` | 7 offline tests (`node --test experiment.test.cjs`) | no |
| `ross-snapshot.cjs`, `ross-report.cjs` | Evidence export and report. `ross-snapshot` overwrites `ROSS-EVIDENCE-2026-11-25.json` | no orders, rewrites a file |
| `analyze-fees.cjs` | Exact integer microdollar fee model | no |
| `.private-evidence/` | Private ledger and JSONL. Never share, never reset | - |

# Credentials

`.env` holds `KALSHI_API_KEY_ID` and `KALSHI_PRIVATE_KEY_PATH` (path to the signing key). Run every script with `node --env-file=.env <script>`. Requests are signed by the SDK. `.env`, `.env.txt` and `.private-evidence/` are gitignored.

# Read helper

```powershell
node --env-file=.env kalshi-read.cjs balance
node --env-file=.env kalshi-read.cjs positions --exchange-index 2
node --env-file=.env kalshi-read.cjs orders --status resting
node --env-file=.env kalshi-read.cjs fills --ticker KXBTC15M-26NOV251515-15
node --env-file=.env kalshi-read.cjs markets --series KXBTC15M --limit 5
node --env-file=.env kalshi-read.cjs market <TICKER>
node --env-file=.env kalshi-read.cjs orderbook <TICKER> --depth 10
node --env-file=.env kalshi-read.cjs series KXBTC15M
```

Why a helper: SDK methods take long positional argument lists (`getMarkets` has 15, `getOrders` 9), and a wrong slot silently filters differently or returns HTTP 400. The helper pins the order once.

# Domain notes learned from the experiment

- Balances are **per exchange index** (0 to 3). Orders, positions and balances can need `exchange_index`; KXBTC15M markets observed on index 2. Use the `balance_breakdown`, not only the headline `balance`.
- Quantities are fixed-point strings (`count_fp`, `initial_count_fp`); V2 writes use string `count`, `side: bid` and `price`. Do not infer precision from a printed balance.
- Binary books: a NO bid implies a YES ask (see [system draft](../plans/prediction-market-system-draft.md)).
- Order reads can lag a write; reconcile by client order ID, never replay a create after a timeout.
- Rate limiting (HTTP 429) is real; the snapshot script retries with backoff. Batch reads through the helper with pauses.
- Fees: read the series record for fee parameters (`series KXBTC15M`). Taker fee model observed: 0.07 x price x (1 - price) per contract, rounded up to six decimals.

# State on 2026-11-27

Authenticated balance, positions, orders and market reads succeed; no open orders or positions on exchange index 2. The experiment ledger is terminal (six attempts) and must not be reset. See [Ross plan](../plans/ross-kalshi-evidence-plan.md) and the [verification report](../reports/verification-2026-11-27.md).

# Not built

MCP wrapper, streaming (the draft needs the `cfbenchmarks_value` BRTI channel), order-book synchronization, a `VenueAdapter`. These belong to increment 1 of the [system draft](../plans/prediction-market-system-draft.md).
