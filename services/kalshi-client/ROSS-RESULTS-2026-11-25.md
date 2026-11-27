# Bitcoin 15-minute market: production findings for Ross

25 November 2026. Live authenticated Kalshi records through 2026-11-25T20:15:22.047Z. Market KXBTC15M-26NOV251515-15 on exchange index 2. Order and fill labels below are aliases. The companion JSON contains selected production response fields with private identifiers removed.

**Result in plain English:** The exchange accepted an original order for exactly 0.01 contract. Six live orders produced five executions. Each execution was the only fill on its order, so the data cannot tell us how Kalshi groups three matches at one price. A taker fee of $0.017 reconciled to cash. The four maker fills reported zero fees. No partial-fill terminal case was observed.

## Can you submit exactly 0.01 contract?

**Yes, under the tested conditions.** At 20:00:28 UTC, Order-1 submitted an original 0.01-contract Yes bid at $0.0100. Production returned HTTP 201, filled 0.00 and left 0.01 resting. Cancellation returned HTTP 200 and reduced the order by 0.01. A separate signed Get Order returned initial_count_fp = 0.01 and status = canceled. This establishes acceptance on this market at this price. It does not establish universal acceptance on other markets or at every price. [Rule 13.1(a)](https://www.cftc.gov/sites/default/files/filings/orgrules/26/01/rules01122636538.pdf#page=3) · [Get Order schema](https://docs.kalshi.com/api-reference/orders/get-order.md).

| Alias | Original size | Yes limit ($) | Filled | Status | Still resting | Fees ($) |
|---|---:|---:|---:|---|---:|---:|
| Order-1 | 0.01 | 0.0100 | 0.00 | canceled | 0.00 | 0.000000 |
| Order-2 | 1.00 | 0.9500 | 1.00 | executed | 0.00 | 0.017000 |
| Order-3 | 0.15 | 0.5100 | 0.15 | executed | 0.00 | 0.000000 |
| Order-4 | 0.15 | 0.5200 | 0.15 | executed | 0.00 | 0.000000 |
| Order-5 | 4.32 | 0.7400 | 4.32 | executed | 0.00 | 0.000000 |
| Order-6 | 0.28 | 0.7800 | 0.28 | executed | 0.00 | 0.000000 |

## Same-price fills and fee grouping

Order-2 filled immediately at $0.5900 against its $0.9500 limit. The exchange reported one distinct taker fill of 1.00 contract and a $0.017000 fee. The private fill_id and trade_id values matched. The order-level taker fee was also $0.017000. No order in this sample had multiple reported fills at the same price. The per-fill and combined predictions coincide on a single fill, so this sample cannot discriminate them. Private fills do not identify opposing resting-order owners. A guarantee about same-owner versus different-owner matching still requires an exchange trace. [Get Fills, Fill fields](https://docs.kalshi.com/api-reference/portfolio/get-fills.md) · [FIX trade reports, tags 32, 137 and 880](https://docs.kalshi.com/fix/order-entry).

## Rounding when the order ends

For Order-2 the quadratic taker fee before grid alignment was 0.07 × 1 × 0.59 × 0.41 = $0.016933. Its $0.59 principal plus the $0.017 fee lowered cash from $10 to $9.393. This directly supports the finer grid for this execution. Formal member classification was not independently verified. The residual in the last column is calculated; the exchange did not report an accumulator balance.

| Alias | Assumed grid ($) | Per-fill model ($) | Combined same-price model ($) | Reported fee ($) | Modeled residual ($) |
|---|---:|---:|---:|---:|---:|
| Order-2 | 0.0001 | 0.017000 | 0.017000 | 0.017000 | 0.000067 |
| Order-2 | 0.01 | 0.020000 | 0.020000 | 0.017000 | 0.003067 |
| Order-3 | 0.0001 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Order-3 | 0.01 | 0.003500 | 0.003500 | 0.000000 | 0.003500 |
| Order-4 | 0.0001 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Order-4 | 0.01 | 0.002000 | 0.002000 | 0.000000 | 0.002000 |
| Order-5 | 0.0001 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Order-5 | 0.01 | 0.003200 | 0.003200 | 0.000000 | 0.003200 |
| Order-6 | 0.0001 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Order-6 | 0.01 | 0.001600 | 0.001600 | 0.000000 | 0.001600 |

**Fully filled:** immediate cash and fee records for Order-2 contain no additional refund. **Partial cancellation and expiry:** No order had a nonzero partial fill followed by cancellation or expiry. An unfilled cancellation has no rounding residue to test. A later credit, pooling or permanent forfeiture requires a separately identifiable ledger entry or clearing guidance. No observation on this one account establishes the terminal policy for both precision classes. [Fee Rounding, steps 1–5 and accumulator example](https://docs.kalshi.com/getting_started/fee_rounding).

The ledger below distinguishes what each trial sought from what it actually produced. A scheduled expiry or a cancellation request by itself is not proof that a partially filled order ended that way.

Order-3 sought partial fill then expire. Actual: 0.15 of 0.15 filled; final status executed. Last exchange update 2026-11-25T20:07:12.586484Z. Scheduled expiry 2026-11-25T20:07:23.000Z.

Order-4 sought partial fill then cancel. Actual: 0.15 of 0.15 filled; final status executed. Last exchange update 2026-11-25T20:08:54.715811Z. Scheduled expiry 2026-11-25T20:09:40.000Z.

Order-5 sought partial fill then cancel. Actual: 4.32 of 4.32 filled; final status executed. Last exchange update 2026-11-25T20:11:03.173218Z. Scheduled expiry 2026-11-25T20:11:48.000Z.

Order-6 sought partial fill then expire. Actual: 0.28 of 0.28 filled; final status executed. Last exchange update 2026-11-25T20:12:09.255177Z. Scheduled expiry 2026-11-25T20:12:23.000Z.

## Cash, settlement and exposure

Experiment principal $4.159700, fees $0.017000, cumulative spend $4.176700, budget remaining $5.823300. Latest account cash $11.7233. The $1 and $7 allocations between exchange indices used existing funds. Total internal movement $8; additional deposits $0.

Settlement records: KXBTC15M-26NOV251515-15 resolved yes at 2026-11-25T20:15:04.188689Z, reported revenue 590 cents. Open experiment orders: 0. Positions reported: none. Settlement proceeds, if any, are separate from a fee rebate. [Get Settlements](https://docs.kalshi.com/api-reference/portfolio/get-settlements).

**Trading outcome:** Cash settlement returned $5.90 for the 5.90 Yes contracts. Experiment net P&L, including fees, was 1.7233 USD. Spend and budget remaining above exclude recycling settlement proceeds.

**Cash cross-check.** Opening cash was $10.0000. Opening cash minus executed principal and actual fees plus observed settlement revenue gives $11.723300. Compare with the exact account cash above. A match leaves no separately visible cash credit as of this snapshot. A pooled or later statement adjustment remains outside this observation window.

**What remains for Kalshi:** a worked internal matching trace for three same-price resting orders with common versus separate ownership, plus the ledger event, timing and statement label (if any) for the final residual on filled, canceled and expired orders at both balance precisions.
