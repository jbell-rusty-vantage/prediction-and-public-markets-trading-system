# Production evidence plan | KXBTC15M

Objective: obtain evidence about a particular order, not demonstrate profitability. No trade has been run for this plan. User's ceiling is $10 total including fees. Treat it as cumulative spend, not $10 per scenario; never replenish it with sale or settlement proceeds. A single tiny acceptance may cost little; no budget guarantees counterparties, partial fills, an identifiable accounting difference or a clearing answer.

## Before any write

1. Inspect existing orders, fills and statements first. Reuse a qualifying record. Verify fresh series fee parameters, active child market ticker (not the series ticker), close time, tick grid, contract rules, book, available balance by exchange index and account precision/class if known. Mark unknowns. Never infer precision from a printed balance's decimal places.
2. Keep a local private evidence log outside version control. For each attempt assign a unique client order ID. Capture UTC time, environment, ticker, side, buy/sell, original decimal quantity, limit price, expiry/time-in-force, pre-trade book, fees and cash available. Preserve whitelisted request/response fields, status code and exact rejection reason. Never log raw SDK errors, headers or private keys. Use consistent pseudonyms for IDs in shareable copies.
3. Use buys with a hard limit and one outstanding test at a time. Reserve worst-case buy cost plus a conservative fee/rounding allowance before sending; stop if the remaining budget or correct-index funds cannot cover it. No market orders, automatic retries, top-ups or coordinated/self-matches. On timeout or ambiguous response, reconcile by client order ID before any further write. Save the write response; order reads can briefly lag. Confirm cancellation or expiration and any intervening fills. Log outstanding exposure and eventual settlement.

## A. Original 0.01 acceptance — strongest proof per dollar

Choose an active KXBTC15M instance with time to cancel. Submit one valid buy limit for exactly 0.01 using the current SDK/order schema's fractional quantity field. Omit a conflicting integer count. Example only: at a valid 40¢ limit the maximum principal is $0.004 before fees. A nonmarketable resting order is sufficient; an execution is unnecessary. Capture acceptance and retrieve Get Order. Preserve order_id, ticker, limit, timestamp, status and initial_count_fp = "0.01". Cancel if still open and reconcile. An accepted record establishes acceptance for this account, price, market and time. A size/notional rejection narrows the failed conditions; a price, auth, fund, shard, close or post-only rejection does not establish a size floor. A rejected example cannot establish a universal minimum. A public 0.01 trade print or private 0.01 fill alone is insufficient.

## B. Same-price matches — observe natural fills, then compare hypotheses

Find an existing or naturally occurring order with several distinct fills at the same price. Aggregate public book depth cannot reveal the number of resting orders or their owners. Do not spend the budget trying to manufacture three fills. Paginate private fills filtered by order_id; retain unique fill_id, legacy trade_id (alias on private REST), timestamp, size, price, is_taker and fee_cost. Obtain final order maker/taker fees. Sum distinct rows once. Calculate two predictions with decimal arithmetic: fee calculation per reported fill with a shared order accumulator versus combining same-price quantities before calculating. Keep role/rate and precision consistent. Compare per-row fees where available and totals; if predictions coincide the sample cannot distinguish the hypotheses. If they differ, record which prediction matches and by how much. Even a distinguishing sample cannot identify common ownership or guarantee internal grouping in all cases. Request an anonymized resting-order-to-match trace from matching staff for that claim.

## C. Terminal residue — three separate cases

Seek one fully filled order, one naturally partially filled then canceled order, and one naturally partially filled order ending by scheduled expiry with its expiration timestamp retained. For expiry verify the reason where available: some channels encode expiry as canceled. An unfilled cancellation proves nothing about residuals. Prefer existing records. Use only a case whose reconstructed residual is nonzero; zero is an uninformative terminal test.

For each buy fill in execution order, compute model fee at actual role/rate, round up to six dollar decimals, calculate signed revenue (negative quantity × price), floor revenue minus trade fee to the applicable balance grid, and add the alignment difference to the order accumulator. Apply rebates in whole balance-grid units up to the amount that keeps the fill's net fee nonnegative. Carry the remaining accumulator forward. Follow the official rounding guide for precise definitions. If class/precision is unknown, calculate both scenarios separately. Save expected residual and observed fee, row by row. A residual is a model output, not a booked refund.

Save balances before, after each terminal event where possible, after settlement, and at a defined later statement cutoff; record UTC observation span. Reconcile order and fill fees, settlement payouts, reserved/released funds, other activity and separately labeled credits. A cancellation can release collateral without refunding a fee. Report "no separately identifiable credit through [time]" if applicable. No visible credit cannot prove permanent forfeiture, and one account cannot establish both precision policies. Seek a clearing ledger event code, timing, statement label and written policy for each ending/class. A comparison that cannot isolate unrelated account activity is inconclusive.

## Result to hand off

One row per case: hypothesis | market and conditions | order alias | observed response and fill count | calculated vs reported fees | terminal status | supporting evidence filenames | observed through UTC | conclusion limited to this sample | unresolved question. Track cumulative spend including fees. Leave unobserved cases open when budget, liquidity or account visibility runs out.

## Primary references

- Production series and listed fee parameters: https://external-api.kalshi.com/trade-api/v2/series/KXBTC15M
- REST operations and write schemas: https://docs.kalshi.com/openapi.yaml
- Get Order, original quantity, order totals and read lag: https://docs.kalshi.com/api-reference/orders/get-order.md
- Private fill IDs and fee_cost: https://docs.kalshi.com/api-reference/portfolio/get-fills.md
- Rounding Mechanics and worked accumulator table: https://docs.kalshi.com/getting_started/fee_rounding
- Execution reports, expiry, size/notional rejects: https://docs.kalshi.com/fix/order-entry
- Rule 13.1(a), default unit and exceptions: https://www.cftc.gov/sites/default/files/filings/orgrules/26/01/rules01122636538.pdf#page=3
- Trading fee coefficients: https://kalshi.com/docs/kalshi-fee-schedule.pdf

