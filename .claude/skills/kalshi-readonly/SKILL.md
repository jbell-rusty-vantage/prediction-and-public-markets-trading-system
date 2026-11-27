---
name: kalshi-readonly
description: Read-only access to the owner's Kalshi account and public Kalshi market data through kalshi-client/kalshi-read.cjs. Use to check balance by exchange index, positions, orders, fills, series, markets and order books for tickers like KXBTC15M, without placing, cancelling or amending any order.
---

# Hard rules

1. Use **only** `kalshi-read.cjs`, `balance.cjs`, `node --test experiment.test.cjs`. Do not run `experiment.cjs` with `--live`, `--fill-test`, `--partial-expire`, `--partial-cancel`, `--depth`, or any `--live --reconcile`. Do not write code that calls `createOrderV2`, `cancelOrderV2`, `amendOrderV2`, `decreaseOrderV2`, `batch*`, `cancelAllOrders`, transfers or subaccount mutators.
2. Do not read, edit, delete or reset `.private-evidence/` (`ledger.json`, `run.lock`). Do not run `ross-snapshot.cjs` casually: it overwrites `ROSS-EVIDENCE-2026-11-25.json`.
3. Never print `.env` or the private key. Keys come from `KALSHI_API_KEY_ID` and `KALSHI_PRIVATE_KEY_PATH` via `node --env-file=.env`.

# Commands (run from `services/kalshi-client/`)

```bash
node --env-file=.env kalshi-read.cjs balance                        # cash split by exchange_index 0-3
node --env-file=.env kalshi-read.cjs positions --exchange-index 2   # also --ticker --event
node --env-file=.env kalshi-read.cjs orders --status resting        # also --ticker --event
node --env-file=.env kalshi-read.cjs fills --ticker <T> [--order-id <ID>]
node --env-file=.env kalshi-read.cjs markets --series KXBTC15M --limit 5 [--status open]
node --env-file=.env kalshi-read.cjs market <TICKER>
node --env-file=.env kalshi-read.cjs orderbook <TICKER> --depth 10
node --env-file=.env kalshi-read.cjs series KXBTC15M                # fee parameters, terms URL
node --test experiment.test.cjs                                     # 7 offline tests
```

Output is JSON. Page with `--cursor <cursor from the previous page>`. Pause between bursts; HTTP 429 means slow down, do not hammer.

# Domain model

- Hierarchy: **series** (template, holds fee parameters and terms) to **event** to **market** (the tradable ticker, e.g. `KXBTC15M-26NOV251515-15`). Always use the child market ticker, not the series ticker, when reading a book or order.
- Binary YES/NO. A book is a single YES-price book: a NO bid of 0.44 implies a YES ask of 0.56. Buy NO and sell YES share a direction; keep economic intent explicit.
- Money and size are decimal strings in dollars (`balance_dollars`, `yes_price_dollars`, `count_fp`). Never use floats for money. The headline `balance` number is integer cents; use `balance_dollars` and `balance_breakdown`.
- Balances, positions and orders are scoped by `exchange_index`; KXBTC15M markets showed index 2. If a read looks empty, retry with the right `--exchange-index` before concluding there is nothing.
- Taker fee observed: 0.07 x price x (1 - price) per contract, rounded up to six decimals; maker fills had zero fee in the experiment. Confirm with `series <T>` rather than assuming.
- Order reads can lag writes. Never infer state from absence.

# Known state

Credentials work (verified 2026-11-27). The Ross experiment is complete and frozen: six attempts, all terminal; $10 cumulative cap with $1.60 module capacity left; do not clear the ledger. See `docs/plans/ross-kalshi-evidence-plan.md`.

# Typical read tasks

- **Account snapshot:** `balance`, `positions --exchange-index 2`, `orders --status resting`. Report cash by index, open exposure, resting orders.
- **Market check:** `series KXBTC15M`, `markets --series KXBTC15M --limit 5`, `market <T>`, `orderbook <T> --depth 10`. Report close time, status, tick grid, best bid/ask per side, depth at the size of interest, fee parameters.
- **After-the-fact review:** `fills --ticker <T>`; sum distinct `fill_id` once; compare `fee_cost` to the fee model.

# If asked to trade

Stop. Say the repository's rule: no agent-initiated trading, and the existing Kalshi executor enforces a persistent budget ledger that must not be bypassed. Require an explicit in-session instruction naming market, side, size and limit, and use the reviewed `experiment.cjs` path, not new ad hoc order code.

# SDK footnote

`kalshi-typescript` 3.37.0 methods take long positional parameter lists (`getMarkets` 15, `getOrders` 9). Wrong slots silently filter wrongly or give HTTP 400. Add new reads to `kalshi-read.cjs` with named flags instead of calling the SDK positionally in new scripts.
