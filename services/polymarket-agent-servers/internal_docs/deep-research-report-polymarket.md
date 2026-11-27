# Polymarket CLOB v2 for an Institutional Research and Trading System

## Executive summary

Polymarket CLOB v2 is a hybrid market structure: order matching happens offchain in a centralized limit order book, but trades settle atomically on Polygon through Exchange contracts, with non-custodial EIP-712-signed orders. The official API surface is split across the Gamma API for market discovery, the CLOB API for books/prices/trading, the Data API for positions and public analytics, and the Bridge API for deposits and withdrawals. In CLOB v2, Polymarket moved from USDC.e collateral to pUSD, changed the exchange signing domain to version `2`, removed the old nonce-based uniqueness model in favor of millisecond timestamps, and made fees dynamic at match time rather than embedded in signed orders. V1-signed orders are no longer accepted in production, and pre-cutover open orders were wiped. citeturn4search15turn14search6turn16search4turn9view0turn9view1turn9view4turn9view5turn9view6

For an institutional system, the most realistic alpha stack is not “one master model,” but three interacting layers: structural edge, informational edge, and execution edge. Structural edge comes from market making, fee/rebate-aware liquidity provision, split/merge parity, negative-risk conversions, and cross-contract logical arbitrage. Informational edge comes from fast ingestion of official sources, news, polls, odds, and social signals, with explicit parsing of market rules and clarifications. Execution edge comes from queue-aware routing, reliable reconciliation, and operational hardening around heartbeats, restarts, rate limits, geoblocking, and bridge/relayer dependencies. The system should treat resolution text and dependency logic as first-class data, not metadata. citeturn27view1turn27view0turn15view0turn8view0turn8view2turn33view0turn19view0turn19view1

LLMs are best used as research and forecasting components, not as unsupervised execution oracles. The strongest design pattern is a multi-stage agent pipeline in which models retrieve fresh evidence, produce structured forecasts, expose uncertainty, and then pass through statistical calibration and hard risk checks before any order is sent. That direction is consistent with recent forecasting research showing that retrieval-augmented or tool-using LLM systems can approach strong human crowd baselines, and with calibration research showing that raw model confidence is unreliable unless post-processed. OpenAI’s current API guidance also points toward stateful Responses workflows, tool use, Structured Outputs, and evals as the building blocks for reliable production systems. citeturn24view3turn24view4turn24view5turn24view6turn20search16turn20search0turn20search1turn20search6

If you want a practical build order, the MVP should begin with discovery, normalized market/rule graph construction, order-book capture, on-chain reconciliation, conservative cross-contract/taker execution, and human-reviewed LLM research. Only after that foundation is stable should you add continuous market making, reward optimization, more aggressive external arbitrage, and full 24/7 unattended operation. The biggest early failure modes are not model quality; they are false dependency assumptions, rule ambiguity, bad fill simulation, stale or blocked connectivity, and operational mistakes around auth, heartbeats, and restart handling. citeturn17view5turn28search7turn31view0turn33view0turn19view0turn19view2turn24view1

Assumptions used in this report: capital levels, acceptable latency, and risk appetite are open-ended; I therefore optimize for a robust institutional architecture rather than for a specific HFT or low-frequency profile.

## Polymarket mechanics

Polymarket’s economic unit is the binary market, and markets are grouped into events. Each market represents a Yes/No question; prices run from `$0.00` to `$1.00`, and the price is interpreted as an implied probability. On the trading interface, the displayed price is normally the midpoint of the bid-ask spread, but if the spread is wider than `$0.10`, the platform shows the last traded price instead. For a trading system, that means the UI price is not a reliable execution reference; you should always model the actual bid, ask, depth curve, and fee schedule directly. citeturn7search6turn5view7

The official API surface is broad enough to support a full institutional stack. The table below is the minimum map you should build around.

| Surface | Host | Auth | Core use in the system | Primary reference |
|---|---|---:|---|---|
| Gamma API | `gamma-api.polymarket.com` | No | Market discovery, events, tags, series, sports metadata, search, market rules metadata | citeturn14search6turn17view5 |
| CLOB public REST | `clob.polymarket.com` | No | Order books, prices, spreads, midpoints, price history, server time, per-market CLOB config | citeturn29search6turn28search7turn15view1turn15view2turn32search2 |
| CLOB private REST | `clob.polymarket.com` | L2 | Order entry, cancels, user trades, heartbeat, order queries | citeturn11view0turn13view0turn17view4turn32search1turn33view0 |
| Market WebSocket | `ws-subscriptions-clob.polymarket.com/ws/market` | No | Real-time `book`, `price_change`, `last_trade_price`, `tick_size_change`, plus `best_bid_ask`, `new_market`, `market_resolved` | citeturn5view3turn30view1turn30view2 |
| User WebSocket | `ws-subscriptions-clob.polymarket.com/ws/user` | API creds in subscribe payload | Real-time order/trade lifecycle; authoritative status transitions for your own flow | citeturn5view4turn31view0 |
| Data API | `data-api.polymarket.com` | No | Public trades, positions, activity, accounting snapshots, holder/open interest analytics | citeturn16search4turn17view1turn17view2turn17view3turn28search0 |
| Bridge API | `bridge.polymarket.com` | Public endpoints | Deposit, withdraw, quote, status; converts external assets into pUSD on Polygon and back out again | citeturn11view4turn11view5turn18search9 |
| RTDS | `ws-live-data.polymarket.com` | Optional | Comments, crypto prices, equity prices; useful exogenous signal feed | citeturn5view6 |

CLOB v2 introduced changes that matter directly to execution, reconciliation, and migration planning.

| Migration point | Institutional implication | Primary reference |
|---|---|---|
| `USDC.e` collateral was replaced by `pUSD` | Treasury, inventory, and settlement logic must be pUSD-native; API-only traders may need explicit wrapping/unwrapping paths | citeturn9view0turn11view2 |
| Order uniqueness moved from nonce tracking to millisecond `timestamp` | Your signer/executor must handle clock discipline and duplicate suppression differently; call server time and keep monotonic local sequencing | citeturn9view4turn32search2 |
| Fees are now determined by the protocol at match time | Fair-value and fill-cost estimation must query per-market fee parameters instead of reading `feeRateBps` from signed payloads | citeturn9view4turn34view0turn15view1 |
| EIP-712 exchange domain version changed from `1` to `2`, with new verifying contracts | Any raw-signing engine must update domain/version/contract logic or it will fail in production | citeturn9view5turn11view3 |
| Old builder HMAC signing flow was replaced by per-order `builderCode` attribution | Optional monetization/attribution is now simpler, but execution signing and relayer signing are distinct concerns | citeturn9view3turn9view7 |
| Old API keys still work, but V1 clients and V1-signed orders do not | Credential rotation is not required, but all prod paths must be on v2 packages or v2 raw signing; cutover also wiped pre-v2 resting orders | citeturn9view1turn9view6 |

Authentication has two layers. L1 is an EIP-712 signature used to create or derive API credentials. L2 is an HMAC-SHA256 scheme using API key, passphrase, timestamp, and address for authenticated trading requests. Even when you use L2 for HTTP auth, order-creating methods still require the private key because the order payload itself must be EIP-712 signed. The documented wallet modes are `0 = EOA`, `1 = POLY_PROXY`, and `2 = GNOSIS_SAFE`; proxy/Safe-style wallets are the normal mode for Polymarket accounts, while type `0` is for standalone EOAs. citeturn11view0

Order semantics are straightforward but critical. All Polymarket orders are limit orders at the primitive level. “Market orders” are implemented by sending marketable limit orders with immediate-or-cancel behavior: `FOK` fills fully or cancels; `FAK` fills what it can and cancels the remainder. Passive quoting uses `GTC` or `GTD`, and post-only is allowed only with those resting order types; if a post-only order would cross the spread, it is rejected. For market orders, the `price` field is a worst-price limit rather than a desired execution price. Batch order placement is supported up to 15 orders per request, and multi-cancel supports up to 3000 IDs. The public book feed includes full depth snapshots plus price-level deltas; `size = "0"` removes a price level. A trade can be split across multiple onchain transactions because of gas limits, and the docs say to reconcile such fragments with `bucket_index` and `match_time`. citeturn5view2turn5view0turn13view0turn28search7turn29search5turn5view1

Per-market microstructure is not uniform. `GET /clob-markets/{condition_id}` returns the token list, minimum order size, minimum tick size, base fee fields, fee-curve parameters, whether RFQ is enabled, whether taker-order delay is enabled, whether Blockaid checks are enabled, and a minimum order-age field. The WebSocket feed also documents automatic tick-size changes when book prices move above `0.96` or below `0.04`. Those details matter operationally because they can invalidate an otherwise-valid quote management policy near the extremes. citeturn15view1turn30view1

Order lifecycle monitoring should be built around the authenticated user channel, not around blind polling. The user stream emits `order` events for placement, update, and cancellation, and `trade` events for matches and subsequent status changes. The documented trade state machine is `MATCHED → MINED → CONFIRMED`, with non-terminal `RETRYING` and terminal `FAILED` branches. Separately, the heartbeat endpoint is a built-in kill switch: if heartbeats are not sent regularly, Polymarket will automatically cancel all open orders for that user. A production strategy should therefore treat heartbeat, trade-state lag, and user-stream liveness as top-tier alert conditions. citeturn31view0turn33view0

Resolution is decentralized through UMA’s Optimistic Oracle workflow. Each market has a rule bundle that specifies the resolution source, end date, and edge-case handling, and Polymarket’s own help pages are explicit that the rules define the resolution, not the market title alone. A proposer can submit an outcome with a bond that is typically `$750 pUSD`; there is then a two-hour challenge window. If undisputed, the market resolves. If disputed once, the process goes into another proposal round; if the second round is also disputed, it escalates to UMA’s DVM token-holder vote after a 24–48 hour debate period, and the vote itself takes about 48 hours. Final outcomes include proposer wins, disputer wins, too early, and a rare unknown/50-50 case. Once UMA finalizes, Polymarket states it cannot alter or reverse the resolution. Winning tokens can then be redeemed via the CTF collateral adapter into pUSD, and winning claims remain redeemable without a deadline. citeturn8view0turn8view1turn8view2turn8view3

Collateral and cash movement now center on pUSD. The official docs describe pUSD as a standard ERC-20 on Polygon backed by USDC, with onchain enforcement via collateral contracts. Traders can wrap `USDC.e → pUSD` through the CollateralOnramp, and standard inventory operations are split, merge, and redeem. The relayer can sponsor gasless wallet deployment, approvals, splits, merges, redeems, and transfers, which is useful if you are operating proxy wallets or want operator simplicity. Deposit flows bridge and swap inbound assets into pUSD on Polygon. Withdrawals can unwrap pUSD to USDC and route through a Uniswap v3 pool; the docs warn that the pool can be exhausted, and recommend splitting very large withdrawals. citeturn11view2turn8view4turn11view1turn11view4turn11view5

Fees, rebates, and incentives are large enough to change strategy design. In fee-enabled categories, taker fees are computed as `fee = C × feeRate × p × (1 - p)`, where `C` is shares traded and `p` is price. Makers are never charged fees. Geopolitical and world-event markets are fee-free; categories such as crypto, sports, finance, politics, economics, culture, weather, tech, mentions, and general markets can carry taker fees. Maker rebates are paid daily in USDC and are funded by a share of those taker fees, with calculations done per market. There is also a separate liquidity rewards program for incentivized markets that scores passive liquidity based on size, spread, and two-sided quoting. A serious system therefore needs two PnL views: raw trading alpha and incentive-adjusted alpha. citeturn34view0turn27view1turn27view0

Rate limiting and operational constraints are not trivial. Polymarket says limits are enforced by Cloudflare over sliding windows, and that throttling may delay or queue requests. Documented rates include `15,000` general requests per 10 seconds; `1,500` `/book` requests per 10 seconds; `3,500` `POST /order` requests per 10 seconds plus `36,000` per 10 minutes sustained; `3,000` `DELETE /order` per 10 seconds plus `30,000` per 10 minutes sustained; and `25` relayer `/submit` requests per minute. The error reference also documents `429` behavior. Independently, the matching engine has a recurring restart window on Tuesdays at `7:00 AM ET`, usually about 90 seconds, during which order-related endpoints return `425`. Finally, trading is geoblocked in many locations, and the official geoblock endpoint should be checked before order routing. citeturn5view5turn12view0turn19view2turn19view0turn19view1

## Strategy taxonomy and economics

The taxonomy below is an analytical synthesis grounded in Polymarket’s documented mechanics—fees, rewards, split/merge, negative risk, resolution rules, and public market data—together with prediction-market and market-microstructure literature. It is intentionally broader than “directional betting,” because in a venue like Polymarket a large share of institutional edge can come from structure and execution rather than from first-order forecasting alone. citeturn27view1turn27view0turn15view0turn8view0turn25search2turn26view0turn24view1

| Strategy family | Expected return driver | Data needs | Latency sensitivity | Capital need | Dominant risks | Mechanic anchors |
|---|---|---|---|---|---|---|
| Market making | Spread capture, quote skew, rebate capture | Live L2 books, fills, fee/rebate config, inventory state | High | Medium to high | Adverse selection, inventory blowups, heartbeat/restart failures | Maker rebates, liquidity rewards, user/market WS citeturn27view1turn27view0turn30view1turn31view0turn33view0 |
| Reward-aware liquidity provision | Sponsored reward APR plus spread | Reward config, order scoring, midpoint/spread | Medium to high | Medium | Incentive gaming traps, fill droughts, one-sided exposure | Liquidity scoring and order-scoring endpoints citeturn27view0turn6search6 |
| Intra-market parity arbitrage | Buy underpriced complementary exposure or sell overpriced bundle | Best asks/bids, split/merge costs, fees | Medium to high | Medium | Legging, fee leakage, low depth | Split/merge inventory ops, binary payoff structure citeturn8view4turn8view3turn34view0 |
| Negative-risk and cross-contract arbitrage | Logical inconsistencies across mutually exclusive outcomes / linked markets | Dependency graph, neg-risk flags, books, rule text | Medium | Medium to high | False dependency assumptions, resolution-source mismatch, execution fragmentation | Neg-risk conversion; arbitrage evidence in on-chain data citeturn15view0turn26view0 |
| External basis arbitrage | Divergence versus sportsbooks, brokers, polls, related exchanges | External odds/news/polls plus Polymarket quotes | Medium | Medium | Rule mismatch, market timing mismatch, jurisdiction/access limits | Public discovery + price APIs, geoblocking docs citeturn17view5turn28search7turn19view1 |
| Informational and event-driven | Faster or better interpretation of new information | News/social/polls/official sources, RTDS, rules | Medium to very high | Low to medium | Fake news, stale evidence, market ambiguity | RTDS, resolution-source importance, LLM forecasting literature citeturn5view6turn8view0turn24view3turn24view5 |
| Time-decay and pre-resolution convergence | Collapse of uncertainty, horizon compression, stale passive quotes | Event clock, depth, resolution pipeline, dispute state | Medium | Medium | Disputes, clarifications, sudden news shocks | Resolution mechanics and near-resolution microstructure facts citeturn8view0turn8view3turn24view1 |
| Resolution and ambiguity specialists | Correctly pricing edge cases and rule interpretation | Full rule text, clarification history, official sources | Low to medium | Low to medium | Tail legal/reputational risk, clarification changes, “Unknown/50-50” scenarios | Rules/clarifications/disputes define outcome, not title alone citeturn8view2turn8view1turn8view0 |
| Portfolio overlays and relative value | Better capital allocation, hedging, correlation control | Exposure graph, payout graph, historical labels | Low | Medium to high | Hidden concentration, wrong dependency estimates | Data API positions/activity and market graphing citeturn17view1turn17view2turn17view3 |

Market making is the most “institutional” native strategy because Polymarket has explicit documented maker economics. Taker fees fund daily USDC maker rebates on fee-enabled categories, and some markets add separate liquidity incentives that reward size, tight spreads, and especially two-sided quoting. The practical implication is that market-making fair value should not be “midpoint only”; it should be midpoint plus expected rebate value minus inventory risk minus adverse-selection risk. That is particularly important in categories where reward streams are meaningful enough to justify quoting slightly through a pure unincentivized fair value. citeturn27view1turn27view0turn34view0

The biggest market-making failure mode is informational adverse selection. The quote that looks attractive in a calm market becomes toxic when a headline, poll, court ruling, injury report, or macro release arrives before your model incorporates it. Polymarket’s operational rules add extra failure modes: the user heartbeat can auto-cancel all your open orders if your liveness process fails; weekly restarts generate `425` responses; and tick size can change near the extremes, which can suddenly invalidate quote heuristics or queue-position assumptions. Near resolution, a recent preprint on Polymarket microstructure also reports depth decay and substantial differences between feed-inferred and on-chain trade direction, which matters for backtests and toxicity models. citeturn33view0turn19view0turn30view1turn24view1

Structural arbitrage has at least three variants on Polymarket. The first is binary parity within a market: complementary Yes and No claims sum to one dollar at resolution, so there are moments when the live order books imply an underpriced or overpriced bundle after fees, letting you buy or sell an effectively hedged payoff. The second is split/merge arbitrage: when quotes diverge from the cost of creating or collapsing matched Yes/No inventory, you can use CTF inventory operations to monetize the gap. The third is negative-risk and cross-contract arbitrage: in designated multi-outcome events, one No share can be converted into one Yes share in every other market, which makes certain dependency violations mechanically tradable. The 2025 AFT paper on Polymarket arbitrage reports two broad forms—market rebalancing and combinatorial arbitrage—and estimates about `$40 million` in realized extracted profit over its measurement period. citeturn8view4turn8view3turn15view0turn26view0

The main failure mode in cross-contract arbitrage is not execution latency; it is logical sloppiness. Only some “related” markets are truly dependent. A market with the same topic but a different resolution source, end date, tie-break rule, or clarification can break an apparent arbitrage into a directional gamble. The help center is explicit that the rules and official clarifications control resolution. That means your dependency engine should only treat relationships as hard constraints when they are machine-verifiable from rule text and event structure. Otherwise the relationship should be soft and risk-discounted. citeturn8view2turn8view0turn7search6

External basis trading becomes more attractive when Polymarket covers asset-linked, sports, macro, or political questions that also have liquid analogues elsewhere. The edge is usually not “Polymarket is wrong and external venue is right”; it is “these venues are conditioning on slightly different information sets, user bases, rule texts, and fee regimes.” That can create a monetizable basis, but only if you normalize the proposition itself. In practice, external basis is strongest when you can map the resolution source to a single official observable and when both venues remain open over the same information window. citeturn8view0turn17view5turn34view0

Informational and event-driven trading is the most obvious strategy family, but it is not just “read the news faster.” On Polymarket, the highest-quality signal often comes from a combination of source freshness, rule-aware interpretation, and category-specific priors. For example, a poll shift matters differently in presidential markets, approval markets, and delegate-count markets; a legal filing matters differently for “before date X” markets than for end-of-year markets. LLMs can help here by converting large unstructured bundles into explicit claims, timelines, and conditional probabilities, but they need retrieval, timestamps, and calibration. Recent forecasting papers show that tool-using or retrieval-augmented LLM systems can become competitive with crowd baselines, not that raw one-shot outputs are trustworthy by default. citeturn8view0turn24view3turn24view4turn24view5turn24view6

Time-decay strategies matter because prediction markets are finite-horizon instruments that settle to a point mass. As resolution approaches, many prices should move toward `0` or `1`, but the tradable edge comes less from that tautology than from how quickly the market reprices relative to new evidence, how passive liquidity thins, and how much ambiguity remains in the resolution workflow. The same Polymarket market can be “economically resolved” by common knowledge before it is formally redeemable because the official source or UMA process still needs time. A profitable time-decay strategy therefore needs a calendar of event deadlines, official-source publication patterns, dispute risk, and order-book depth decay. citeturn8view0turn8view3turn24view1

Resolution and ambiguity exploitation is real but should be put behind special controls. The rules pages show how much edge-case logic matters, and the dispute workflow makes clear that even seemingly obvious outcomes can enter “too early,” disputed, or rare `Unknown/50-50` states. The expected-value edge here can be very large because retail traders often focus on the headline question, not the governing rule text. But this is the strategy family most likely to create legal, reputational, and human-oversight problems, so it should be limited to machine-verifiable cases and preferably require manual approval above a notional threshold. citeturn8view0turn8view1turn8view2

## Data, signals, and algorithmic design

A production-grade data stack should separate discovery, market microstructure, authoritative fill/reconciliation, collateral/accounting, and exogenous information. Polymarket’s own docs are rich enough for the first four layers; the fifth must come from outside the Polymarket surface. The system should assume that different strategies consume different clocks: market-making lives on the WebSocket event clock, directional/event-driven trading cares about source-publication time, and settlement/risk management cares about resolution/dispute time. citeturn17view5turn30view1turn31view0turn8view0

| Feed class | Source | Why it is required | Notes |
|---|---|---|---|
| Market/event discovery | Gamma `events` / `markets` | Build the universe, event graph, tags, slugs, rule metadata, live/closed flags | Official best practice is to use `active=true` and work from events downward for live discovery citeturn17view5 |
| Per-market CLOB config | `GET /clob-markets/{condition_id}` | Retrieve token IDs, min order size, tick size, fee curve, RFQ/delay flags, minimum order age | Essential before every strategy activation or quote cycle citeturn15view1 |
| Live books and trades | Market WS + `/book` + `/books` | Drive execution, queueing, slippage, imbalance, and fair-value estimates | Market WS carries snapshots, deltas, trades, tick changes, new markets, and resolutions citeturn30view1turn30view2turn28search7 |
| User order/trade lifecycle | User WS + `/order` + `/orders` + `/trades` + `/heartbeats` | Detect accepted, matched, mined, confirmed, failed, or canceled states | This should be the primary source for execution reconciliation and liveness control citeturn31view0turn17view4turn32search1turn33view0 |
| Historical market panels | `/prices-history` + `/batch-prices-history` | Build OHLC-like probability curves and start backtests quickly | Good for coarse research, insufficient alone for microstructure replay citeturn15view2turn15view3 |
| Portfolio/accounting history | Data API `/positions`, `/activity`, `/trades`, accounting snapshot ZIP | Realized PnL analysis, inventory history, merge/redeem tracking, user analytics | Snapshot ZIP exposes `positions.csv` and `equity.csv` from the same snapshot time citeturn17view1turn17view2turn17view3turn28search0turn28search6 |
| On-chain ground truth | Polygon logs; Goldsky / Dune / Allium | Authoritative fills, conversions, redeems, and wallet-level state | Official docs explicitly point builders to these data sources citeturn17view0 |
| Exogenous side channels | RTDS + external news/social/polls/odds | Event-driven and LLM-based forecasting input | RTDS provides comments plus crypto/equity prices; external sources fill the rest citeturn5view6 |

For storage, the right design is an event-sourced warehouse with versioned rule text. At minimum, keep raw append-only captures for market WebSocket messages, user WebSocket messages, CLOB REST snapshots, Gamma market metadata, Data API portfolio/activity panels, and on-chain events. Then normalize into entity tables such as `events`, `markets`, `tokens`, `rules_versions`, `book_snapshots`, `book_deltas`, `fills`, `orders`, `positions`, `ctf_actions`, `rewards_configs`, and `external_observations`. Keys should include `event_id`, `condition_id`, `token_id`, `order_id`, `trade_id`, `tx_hash`, `match_time`, and `bucket_index`. The versioning of rule text and rule source is not optional, because Polymarket’s own help material makes clear that clarifications and edge-case text govern resolution outcomes. citeturn8view2turn8view0turn5view1

For backtesting microstructure strategies, do not rely on naive trade-direction inference from the public feed alone. A very recent preprint on Polymarket reports that feed-inferred trade direction agrees with on-chain ground truth only about 59% of the time on its sample, and argues that serious microstructure work should join public order-book data to on-chain `OrderFilled` events. Even if later work revises the exact number, the operational lesson is strong: authoritative fill labeling should be on-chain or user-authenticated whenever possible. citeturn24view1

A robust fair-value model should be layered. The first layer is the market prior from current best bid, best ask, midpoint, and top-of-book imbalance. The second layer is structural consistency across dependent markets, complementary exposure, or negative-risk conversion sets. The third layer is exogenous evidence—news, polls, official documents, odds feeds, macro prints, or sports state. The fourth layer is a calibrated LLM posterior that can interpret unstructured evidence and rules but is treated as one model input among several. This approach is consistent with broader order-book research showing predictive value in imbalance and high-frequency state, and with recent LLM forecasting work that improves performance by using retrieval, reasoning, and aggregation rather than one-shot prompting. citeturn22search13turn21search3turn24view3turn24view4

The simplest institutional implementation is to separate valuation from routing: the valuation engine produces a probability distribution and expected edge; the router decides whether to provide or take liquidity. You want a passive path for spread/rebate capture and a taking path for urgent or decaying signals. On Polymarket, that maps naturally to post-only `GTC`/`GTD` orders for maker logic and `FOK`/`FAK` for aggressive logic. “TWAP” and “VWAP” analogs still exist, but they should be adapted to an event market: slice over time, or target a percentage of observed trade flow from `last_trade_price` and public trade streams, while respecting fee curves, tick changes, and event clocks. citeturn5view2turn5view0turn30view1turn17view3

The following pseudocode is intentionally conservative and stays close to documented v2 behavior.

Illustrative order bootstrap and lifecycle handling, based on the documented v2 SDKs, auth model, user/market WebSockets, and heartbeat behavior. citeturn11view0turn30view1turn31view0turn33view0turn32search9

```ts
import { ClobClient, Side, OrderType } from "@polymarket/clob-client-v2";
import WebSocket from "ws";

// PSEUDOCODE: verify exact SDK signatures against the current package docs.
const signer = makeSigner(PRIVATE_KEY);

// L1 -> derive/create L2 API credentials once
const temp = new ClobClient({
  host: "https://clob.polymarket.com",
  chain: 137,
  signer
});
const creds = await temp.createOrDeriveApiKey();

// Rebuild fully-authenticated client
const client = new ClobClient({
  host: "https://clob.polymarket.com",
  chain: 137,
  signer,
  creds,
  signatureType: 2,          // proxy / Safe style wallet
  funderAddress: PROXY_ADDR
});

// Discover one tradable token from market config
const info = await client.getClobMarketInfo(CONDITION_ID);
const yesToken = info.t.find((x: any) => x.o === "Yes").t;
const tickSize = String(info.mts);
const negRisk = MARKET_IS_NEG_RISK;

// Subscribe to public market data
const marketWs = new WebSocket("wss://ws-subscriptions-clob.polymarket.com/ws/market");
marketWs.on("open", () => {
  marketWs.send(JSON.stringify({
    assets_ids: [yesToken],
    type: "market",
    custom_feature_enabled: true
  }));
});

// Subscribe to authoritative user events
const userWs = new WebSocket("wss://ws-subscriptions-clob.polymarket.com/ws/user");
userWs.on("open", () => {
  userWs.send(JSON.stringify({
    auth: {
      apiKey: creds.apiKey,
      secret: creds.secret,
      passphrase: creds.passphrase
    },
    markets: [CONDITION_ID],
    type: "user"
  }));
});

// Passive maker quote
const signedOrder = await client.createOrder(
  {
    tokenID: yesToken,
    side: Side.BUY,
    price: 0.47,
    size: 500,
    expiration: GTD_UNIX
  },
  { tickSize, negRisk }
);

// Post-only works only with resting order types
await client.postOrder(signedOrder, OrderType.GTD, true);

// Liveness / fail-closed behavior
setInterval(async () => {
  await postHeartbeatWithL2Headers();  // /heartbeats
}, 30_000);

// Reconcile lifecycle from user WS:
// PLACEMENT -> UPDATE/CANCELLATION for orders
// MATCHED -> MINED -> CONFIRMED (or RETRYING / FAILED) for trades
```

Illustrative fair-value, execution, and sizing logic for a mixed maker/taker strategy. The key point is to compute edge on an all-in basis—fees, expected rebates, inventory penalties, and slippage—not on raw midpoint differences. citeturn34view0turn27view1turn27view0turn30view1

```python
def fair_value(ctx):
    market_prior = microprice(ctx.best_bid, ctx.bid_sz, ctx.best_ask, ctx.ask_sz)
    structural_prob = dependency_projection(
        raw_prob=market_prior,
        complement_pairs=ctx.complements,
        neg_risk_sets=ctx.neg_risk_sets,
        hard_rule_links=ctx.hard_dependencies,
    )
    external_prob = external_event_model(ctx.news, ctx.polls, ctx.odds, ctx.category_features)
    llm_prob = calibrated_llm_prob(ctx.rule_text, ctx.evidence_bundle, ctx.market_state)

    return weighted_pool([
        ("market", market_prior, 0.35),
        ("structure", structural_prob, 0.20),
        ("external", external_prob, 0.25),
        ("llm", llm_prob, 0.20),
    ])


def route(ctx):
    p = fair_value(ctx)

    maker_ev_buy = (
        p
        - ctx.passive_buy_price
        - expected_slippage_if_filled(ctx, side="BUY")
        + expected_maker_rebate(ctx, side="BUY")
        - inventory_penalty(ctx, side="BUY")
    )

    taker_ev_buy = (
        p
        - ctx.best_ask
        - taker_all_in_cost(ctx, side="BUY", price=ctx.best_ask)
    )

    if ctx.signal_urgency == "HIGH" and taker_ev_buy > ctx.take_threshold:
        # Use immediate order type when information is decaying quickly
        return submit_marketable_order(side="BUY", order_type="FAK", worst_price=ctx.max_take_price)

    if maker_ev_buy > ctx.make_threshold and ctx.can_quote:
        # Use post-only resting quote
        return submit_resting_order(side="BUY", order_type="GTC", post_only=True)

    return "NO_TRADE"


def position_size(ctx, prob):
    raw_kelly = edge_to_kelly(prob, market_price=ctx.reference_price)
    clipped = clip(raw_kelly, 0.0, ctx.max_kelly_fraction)
    return min(
        clipped * ctx.nav,
        ctx.max_market_notional,
        ctx.max_event_notional_remaining,
        ctx.max_category_notional_remaining,
    )
```

Illustrative LLM research-and-forecast path using tool-based retrieval, structured output, and post-hoc calibration. The specific SDK syntax will vary, but the pattern is directly aligned with current OpenAI guidance on Responses, tools, Structured Outputs, and evals. citeturn20search16turn20search6turn20search0turn20search1

```python
FORECAST_SCHEMA = {
    "type": "object",
    "properties": {
        "prob_yes": {"type": "number"},
        "confidence": {"type": "number"},
        "forecast_horizon_utc": {"type": "string"},
        "rule_risks": {"type": "array", "items": {"type": "string"}},
        "evidence": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "claim": {"type": "string"},
                    "source_type": {"type": "string"},
                    "timestamp_utc": {"type": "string"},
                    "reliability": {"type": "number"}
                },
                "required": ["claim", "source_type", "timestamp_utc", "reliability"]
            }
        },
        "freshness_ok": {"type": "boolean"},
        "needs_human_review": {"type": "boolean"}
    },
    "required": [
        "prob_yes", "confidence", "forecast_horizon_utc",
        "rule_risks", "evidence", "freshness_ok", "needs_human_review"
    ]
}

def llm_forecast(market, evidence_bundle):
    result = reasoning_model_with_tools(
        system_prompt="""
        You are a market researcher. Use the market's official resolution rules.
        Produce only structured output. State uncertainty explicitly.
        """,
        inputs={
            "question": market.question,
            "rule_text": market.rule_text,
            "resolution_source": market.resolution_source,
            "market_state": market.state,
            "evidence_bundle": evidence_bundle
        },
        json_schema=FORECAST_SCHEMA
    )

    # Post-hoc calibration learned on resolved historical markets
    raw_p = result["prob_yes"]
    cal_p = category_horizon_calibrator(market.category, market.horizon_bucket).transform(raw_p)

    # Blend with market prior only if evidence is fresh and rule risk is low
    if not result["freshness_ok"] or result["needs_human_review"]:
        return {"status": "ESCALATE"}

    final_p = logit_pool([
        market.midpoint_prior,
        cal_p,
        external_structured_model(market, evidence_bundle)
    ], weights=[0.40, 0.35, 0.25])

    return {"status": "OK", "prob_yes": final_p, "meta": result}
```

## LLM integration and system architecture

A useful mental model is to separate the research problem from the trading problem. The research system should discover candidate markets, gather evidence, parse rules, produce probabilities, and expose uncertainty. The trading system should decide whether the output is strong enough, fresh enough, and coherent enough to justify risk. Recent forecasting work suggests that reasoning plus tool use plus aggregation works materially better than primitive prompting, while calibration work suggests that internal model confidence should not be taken at face value. That is exactly why a Polymarket workflow benefits from an explicit multi-agent chain rather than from a single “trade with an LLM” loop. citeturn24view3turn24view4turn24view5turn24view6

The recommended agent architecture is scanner → researcher → forecaster → calibrator → risk engine → executor → monitor. The scanner finds markets worth attention based on liquidity, spread, category, dependency proximity, scheduled catalysts, or incentive status. The researcher gathers evidence and normalizes it against the official rule text. The forecaster emits structured probabilities and uncertainty. The calibrator corrects systematic bias using historical resolved markets. The risk engine enforces exposure, coherence, freshness, and ambiguity rules. The executor chooses order type and routing path. The monitor watches user-stream states, heartbeats, rate-limit pressure, and PnL drift. Human intervention points sit naturally after research, after forecast calibration, and after anomaly detection. citeturn20search16turn20search0turn20search1turn31view0turn33view0turn19view0

```mermaid
flowchart LR
    G[Gamma discovery] --> I[Ingestion bus]
    C[CLOB REST + Market WS] --> I
    D[Data API + snapshots] --> I
    O[Polygon on-chain events] --> I
    X[News, polls, odds, social, RTDS] --> I

    I --> R[Raw event store]
    R --> F[Feature store and rule graph]

    F --> S[Scanner]
    F --> M[Microstructure models]
    F --> A[Arbitrage graph]
    F --> L[LLM researcher and forecaster]

    S --> L
    M --> K[Risk and portfolio engine]
    A --> K
    L --> K

    K --> E[Execution gateway]
    E --> P[Polymarket CLOB v2]
    E --> Y[Relayer and inventory ops]

    P --> N[Monitoring and reconciliation]
    Y --> N
    N --> H[Human console]
    H --> K
```

This architecture is consistent with Polymarket’s own separation of APIs and with the need for a durable event store. Discovery and metadata live in Gamma. Fast books and trading states live in CLOB REST/WebSocket. Position and accounting history live in the Data API. Token operations, bridges, and relayer submission behave more like infrastructure dependencies than price feeds. On-chain logs remain the most authoritative settlement record for fills, conversions, merges, and redeems. Polymarket’s own data-resources page also points builders toward warehouse-oriented providers like Goldsky and SQL analytics surfaces such as Dune and Allium, which is consistent with a warehouse-first design. citeturn14search6turn16search4turn17view0turn30view1turn31view0

Prompting patterns should be narrow and explicit. Good prompts for the researcher ask for: the official resolution rule summary, the strongest pro-Yes and pro-No claims, claim timestamps, missing data, conflicting evidence, and whether clarifications changed the interpretation. Good prompts for the forecaster ask for a numeric `prob_yes`, confidence, forecast horizon, and a short list of rule risks. Good prompts for the calibrator do not ask the model to “self-calibrate”; they apply statistical adjustment learned offline. Good prompts for the risk gate ask for contradictions with related markets and explicit escalation if freshness or rule confidence is poor. Structured Outputs are especially valuable here because they force every stage to produce machine-checkable records rather than prose that downstream systems must guess at. citeturn20search0turn20search7turn20search2turn24view5turn24view6

The conversion from LLM output to tradable probability should be statistical, not rhetorical. A solid workflow is: generate multiple independent forecast drafts; aggregate or pool them; fit isotonic or logistic calibration by category and horizon on resolved historical markets; project probabilities onto hard logical constraints; then blend the calibrated LLM signal with market and external model priors. The ACL forecasting paper on reasoning and tools reports better calibration for its agentic/ensemble method than a simpler GPT-4o baseline, and the calibration literature emphasizes that agreement signals, auxiliary confidence models, and prompt style materially affect calibration quality. On binary event markets, you should evaluate the forecasting subsystem with proper scoring rules such as Brier score and log score, not just directional hit rate. citeturn24view4turn24view6turn22search10turn35view0

```mermaid
flowchart LR
    S[Scanner] --> R[Researcher]
    R --> F[Forecaster]
    F --> C[Calibrator]
    C --> K[Risk gate]
    K --> E[Executor]
    E --> M[Monitor]

    R --> H[Human review]
    F --> H
    M --> H
    H --> K
```

Human-in-the-loop should not be bolted on at the end; it should be policy-driven. Escalate when any of the following occurs: high notional or risk budget; ambiguous or recently clarified rules; dispute-active or pre-resolution anomalies; stale evidence; logically inconsistent probabilities across linked markets; abnormal user-stream status transitions; repeated `425`, `429`, or auth failures; or bridge/withdrawal conditions that can impair liquidity or treasury movement. This is where “institutional-grade” is won: not by eliminating humans, but by using them only where machine confidence should be distrusted. citeturn8view0turn8view1turn8view2turn19view0turn19view1turn19view2turn11view5

Security and compliance should be treated as design constraints, not as documentation. The user WebSocket docs explicitly say not to expose API credentials in client-side code; that implies a server-only execution plane. Polymarket’s geoblock endpoint should be checked before order routing, and the system should fail closed on blocked IPs or unsupported regions. Key material should be split by privilege: signer keys, API credentials, relayer keys, and optional builder attribution should not sit in one runtime identity. Logging should preserve prompt inputs, resolved rule text, probability outputs, order intents, actual fills, and state transitions so that research, compliance, and post-trade review can reconstruct why a trade was made. citeturn31view0turn19view1turn11view1

The roadmap should stage ambition.

```mermaid
gantt
    title Suggested build roadmap
    dateFormat  YYYY-MM-DD

    section MVP
    Discovery and normalized market graph       :a1, 2026-05-05, 21d
    Book capture and event store                :a2, 2026-05-05, 21d
    Conservative executor and hard risk limits  :a3, after a1, 21d
    Backtester and reconciliation               :a4, after a2, 21d
    HITL LLM researcher                         :a5, after a3, 14d

    section Expansion
    Cross-contract arb graph and parity engine  :b1, after a4, 21d
    Calibrated forecaster ensemble              :b2, after a5, 28d
    Reward-aware maker engine                   :b3, after b1, 28d
    Portfolio optimizer and treasury routing    :b4, after b2, 21d

    section Full build
    24/7 monitoring, failover, canary accounts  :c1, after b3, 21d
    Formal evals, sandbox, and release gating   :c2, after b4, 21d
```

## Evaluation, roadmap, and deliverables

Backtesting on Polymarket should be walk-forward and event-driven. The correct split is not just train/test by date; it is train/test by information availability and resolution status. Rules, clarifications, and resolution sources must be versioned so that the simulator never “knows” a later clarification too early. Books should be replayed from a full snapshot plus deltas, and fills should be simulated differently for maker and taker strategies. Taker simulations should cross the displayed live depth and charge category-specific taker fees. Maker simulations should model queue position, cancellation/replacement, rate limits, restarts, heartbeat failures, and expected—not guaranteed—rebate or liquidity-reward capture. citeturn30view1turn34view0turn27view1turn27view0turn19view0turn33view0

The evaluation stack should separate forecasting metrics from trading metrics. For forecasting, use Brier score, log loss, calibration index or ECE-style diagnostics, bucketed reliability plots, and consistency checks across dependent contracts. For trading, use net PnL, max drawdown, return on locked capital, turnover, maker-vs-taker share, realized slippage, quote fill rate, rebate capture, reward capture, cancel-to-fill ratio, stale-order incidents, and capacity under rate limits. For operational quality, add user-stream lag, `MATCHED → CONFIRMED` latency, heartbeat miss count, restart recovery time, and auth/rate-limit exception rates. Proper scoring rules are important here because they reward honest probabilities, not just correct binary direction. citeturn22search10turn24view4turn20search1

A particularly important modeling choice is transaction-cost treatment. On Polymarket, “cost” is not just spread plus taker fee; it can also include market-specific fee curves, lost maker rebates from not being lifted, delayed or failed trade confirmation states, relayer throughput limits, and treasury friction from bridge/off-ramp flows. By the same logic, “alpha” for maker strategies is not just realized spread; it is spread plus incentives minus adverse selection and inventory risk. Any backtest that omits these terms will massively overstate strategy quality. citeturn34view0turn27view1turn27view0turn31view0turn12view0turn11view5

The MVP should be deliberately conservative and prioritized around correctness before scale.

| Priority | MVP feature | Why it belongs in the first release |
|---|---|---|
| Highest | Live market discovery and normalized rule graph | Everything else depends on correct market identity, token mapping, and rule text |
| Highest | Event store for market WS, user WS, and on-chain reconciliation | Needed for truthful backtests, monitoring, and post-trade analysis |
| Highest | Hard risk engine with heartbeat, geoblock, restart, and kill-switch handling | Prevents avoidable operational losses |
| High | Cross-contract and parity scanner | Structural edge is easier to validate than fully automated informational alpha |
| High | Conservative taker executor using `FAK`/`FOK` | Lets you monetize clear edges before taking on constant maker inventory risk |
| High | Human-reviewed LLM research agent | Improves event interpretation without giving a model direct control of capital |
| Medium | Reward-aware maker engine | Valuable, but only after fill modeling and inventory controls are trustworthy |
| Medium | Statistical calibration service | Required before LLM outputs can drive sizing automatically |
| Later | Full autonomous multi-agent trading across all categories | Desirable end-state, but too risky before the prior layers are stable |

A concise implementation checklist follows.

- Build a rules-first market graph keyed by `event_id`, `condition_id`, and `token_id`, and version every rule/clarification change. citeturn8view2turn17view5
- Ingest Market WS and User WS continuously, and persist raw events before normalization. citeturn30view1turn31view0
- Reconcile fills and settlement operations against on-chain data, not only against public feed heuristics. citeturn17view0turn24view1
- Query per-market CLOB config before trading to pick up tick size, min order size, fee curve, delay flags, and order-age constraints. citeturn15view1
- Implement liveness controls: server-time sync, periodic heartbeat, restart-aware `425` retry logic, and rate-limit backoff. citeturn32search2turn33view0turn19view0turn12view0
- Fail closed on geoblock failures and keep all API credentials server-side. citeturn19view1turn31view0
- Separate raw forecasting from calibrated forecasting, and evaluate both with Brier/log loss plus reliability metrics. citeturn22search10turn24view4turn20search1
- Require human approval for ambiguity-sensitive, dispute-sensitive, or high-notional trades. citeturn8view0turn8view1turn8view2

Open questions and limitations remain. The exact saturation level of structural arbitrage on current Polymarket books is not directly answered by official docs; the best public evidence is still academic or preprint work. The incremental value of LLM forecasting above market priors is also strategy- and category-dependent, and current literature supports “calibrated, tool-using, ensemble systems” more strongly than raw LLM confidence. Finally, queue-position modeling on Polymarket remains a genuine research problem because public feeds, authenticated streams, and on-chain traces each show a different slice of reality. citeturn26view0turn24view1turn24view3turn24view5turn24view6

The highest-confidence next steps are therefore straightforward: build the normalized data foundation, implement conservative structural strategies first, use LLMs in a retrieval-and-calibration research loop rather than as standalone traders, and only then add reward-aware market making and broader autonomous execution. That path is the shortest route to an institutional system that is both automatable and auditable. citeturn17view5turn27view1turn27view0turn20search16turn20search0turn20search1