Agentic Trading System composed of Polymarket and Private/Public Market components.

Polymarket system trading strategies. High level.

1. (Most Important Trading Strategy) Why? It is information-driven, explicit and is a first-class type of profitability on Polymarket
   Strategy summary: LLM-assisted event-driven directional trading

This strategy trades Polymarket binary markets when the system believes the market’s implied probability is wrong after new information arrives.

Core rule:

If model_probability > market_price + edge_threshold → buy YES
If model_probability < market_price - edge_threshold → buy NO
Otherwise → no trade

The LLM workflow is not the trader itself. It is a probability-update engine that converts fresh, messy real-world information into structured evidence, rule interpretation, confidence estimates, and trade/no-trade recommendations.

The edge comes from:

faster information ingestion

- better interpretation
- calibrated probability estimation
- disciplined execution
  Critical implementation components
  Component Purpose
  Market scanner Finds candidate Polymarket markets by liquidity, volume, spread, category, upcoming catalyst, and resolution date.
  Trigger engine Starts workflows from news events, scheduled checks, price moves, social signals, official-source updates, or manual requests.
  Source ingestion service Pulls temporally sensitive evidence from news, official sources, filings, APIs, social feeds, polls, sports data, macro releases, etc.
  Market rule parser Extracts the exact resolution criteria, deadline, oracle/source, edge cases, and ambiguity risks.
  Durable agent orchestrator Runs multi-step workflows with retries, state persistence, checkpoints, idempotency keys, and resumability.
  LLM research agents Summarize evidence, extract claims, compare sources, detect contradictions, and produce structured research packets.
  Forecasting agent Converts evidence into a probability estimate for YES/NO, with rationale, uncertainty, freshness, and confidence.
  Calibration layer Adjusts raw LLM/model probabilities using historical performance, category-specific bias correction, and proper scoring metrics.
  Decision engine Compares calibrated probability against market price, fees, slippage, spread, liquidity, and risk thresholds.
  Budget/risk manager Enforces max notional, per-market exposure, category exposure, daily loss limits, drawdown limits, and capital lockup constraints.
  Execution service Places CLOB v2 orders using correct token IDs, side, order type, price limits, and size constraints.
  Order/reconciliation service Tracks submitted orders, fills, cancellations, positions, PnL, and settlement state.
  Idempotency service Prevents duplicate trades from retries, repeated triggers, agent restarts, or overlapping scheduled runs.
  Scheduler Runs recurring market reviews and controls how long a strategy remains live for each event window.
  Monitoring/alerting Watches data freshness, agent failures, latency, price movement, unresolved orders, risk breaches, and execution errors.
  Human review console Required for high-notional trades, ambiguous rules, low-confidence forecasts, or conflicting evidence.
  Audit log Stores source evidence, prompts, outputs, probabilities, decisions, order intents, fills, and post-trade outcomes.
  Minimal workflow

1. Detect catalyst or scheduled event
2. Load Polymarket market + rule text
3. Ingest fresh external evidence
4. LLM agents extract structured claims
5. Forecasting agent estimates YES probability
6. Calibration layer adjusts probability
7. Decision engine compares probability vs market price
8. Risk engine checks exposure and budget
9. Execution service places CLOB v2 order
10. Monitor position until exit or resolution
    Core implementation principle

The system should treat every trade as a reproducible decision:

market state

- evidence state
- rule interpretation
- probability estimate
- risk constraints
  = trade / no-trade

The goal is not “LLM trades automatically.”
The goal is durable, auditable probability production connected to disciplined execution.

2. SCENARIO: MARKET MAKING + REWARD FARMING (FULL WALKTHROUGH)
   Context

Market:

“Will Candidate X win the election?”

State:

YES best bid: 0.56
YES best ask: 0.58

NO best bid: 0.42
NO best ask: 0.44

Spread:

~2 cents

Rewards:

High liquidity incentives active
STEP 1 — YOUR SYSTEM DECIDES TO ENTER
What your system evaluates

- Spread wide enough? ✔ (2 cents)
- Volume present? ✔
- Rewards active? ✔
- Volatility low? ✔
- News quiet? ✔

So it says:

This is a good market-making environment
STEP 2 — YOU POST QUOTES

Your system places passive orders:

YES side:
BUY @ 0.56
SELL @ 0.58

NO side:
BUY @ 0.42
SELL @ 0.44

Important:

👉 You are NOT crossing the spread
👉 You are WAITING to be filled

STEP 3 — WHAT YOU ARE ACTUALLY DOING

You are offering:

“I will buy from sellers at 0.56”
“I will sell to buyers at 0.58”

You are acting as:

Liquidity provider
STEP 4 — TRADE FLOW BEGINS
Event 1 — You get hit

Someone wants to sell quickly:

They hit your BUY YES @ 0.56

Now your position:

+1 YES @ 0.56
Event 2 — Market stays stable

No news. Price stays around:

0.57 midpoint
Event 3 — You unwind

Later someone wants to buy quickly:

They lift your SELL YES @ 0.58

Now:

Position = 0 (flat)
STEP 5 — PROFIT BREAKDOWN
Spread capture
Bought at 0.56  
Sold at 0.58  
Profit = 0.02
Rewards (critical)

Polymarket rewards:

Tight spreads
Size
Two-sided quoting

So you also earn:

Rebate income (varies)
STEP 6 — SCALE EFFECT

Do this:

1000 times per day

You get:

Small profits × many trades = meaningful PnL
STEP 7 — THE DANGEROUS MOMENT (ADVERSE SELECTION)

Now let’s break it.

Breaking news hits
Candidate scandal

Market instantly moves:

YES: 0.57 → 0.40
What happens to you

You previously got filled:

+YES @ 0.56

Now market:

Best bid = 0.39
Your unrealized loss
0.56 → 0.40 = -0.16

That wipes out:

8 successful spread trades
WHY THIS HAPPENS

From your earlier understanding:

You are NOT predicting outcomes.

You are:

Selling liquidity to informed traders

When informed traders act:

👉 they take your quotes
👉 because your quotes are stale

REAL INSIGHT (THIS IS THE EDGE)

Market making profit comes from:

Uninformed flow - Informed flow

You win when:

traders are impatient
traders are random
traders are wrong

You lose when:

traders know something you don’t
HOW REWARD FARMING CHANGES THE GAME

Without rewards:

You need spread > risk

With rewards:

You can accept tighter spreads

Because:

Profit = spread + rewards
PRACTICAL SYSTEM BEHAVIOR

Your bot should behave like:

if volatility_low and rewards_high:
quote_tight()

if volatility_increasing:
widen_spread()

if breaking_news_detected:
cancel_all_orders()
WHAT A REAL SYSTEM TRACKS
Microstructure signals
order book imbalance
trade velocity
spread changes
fill rate
Risk signals
sudden price movement
news triggers
inventory exposure
Reward signals
current APR
scoring rules
competition density
KEY FAILURE MODES

1. Inventory accumulation

You keep getting filled on one side:

You become long YES unintentionally

Now you are a directional trader accidentally

2. Latency

You react slower than other bots:

They cancel before news
You don’t
→ you get picked off 3. Fake stability

Market looks calm…

…but hidden information exists

MENTAL MODEL (REFINED)

You said:

“a casino, not a bettor”

Make it more precise:

You are an insurance seller

You collect small premiums:

spread + rewards

But occasionally:

you pay out large claims (adverse selection)
HOW THIS DIFFERS FROM YOUR FIRST STRATEGY
Strategy You rely on
Directional Being right about outcome
Market making Being right about flow + timing
ONE SENTENCE SUMMARY

Market making + reward farming is a strategy where you profit from providing liquidity and capturing spreads and incentives, while managing the risk of being adversely selected by better-informed traders.

3.  Negative-risk / cross-market arbitrage

This strategy is the bigger sibling of parity arbitrage.

Parity arbitrage happens inside one binary market:

YES + NO should equal 1

Negative-risk / cross-market arbitrage happens across multiple related markets:

A wins + B wins + C wins should equal 1

when exactly one outcome can resolve true.

Realistic scenario: “Who will win the party nomination?”

Assume Polymarket has an event group:

Will Alice win the nomination?
Will Bob win the nomination?
Will Carol win the nomination?
Will David win the nomination?

Each is technically a separate binary market:

Alice YES / Alice NO
Bob YES / Bob NO
Carol YES / Carol NO
David YES / David NO

But logically, only one person can win.

Market state

Your system sees executable YES bid prices:

Alice YES bid: 0.48
Bob YES bid: 0.34
Carol YES bid: 0.17
David YES bid: 0.08

Sum:

0.48 + 0.34 + 0.17 + 0.08 = 1.07

That means the market is willing to pay you:

$1.07

for a basket that can only ever pay:

$1.00

So your system detects:

Overpriced mutually exclusive outcome set
Strategy action

Your system sells all YES outcomes:

Sell Alice YES @ 0.48
Sell Bob YES @ 0.34
Sell Carol YES @ 0.17
Sell David YES @ 0.08

Total collected:

$1.07
What happens at resolution

Exactly one candidate wins.

If Alice wins
Alice YES pays $1
Bob YES pays $0
Carol YES pays $0
David YES pays $0

You sold all four.

So your payout obligation:

Pay Alice YES = $1
Pay others = $0
Total owed = $1

Net:

Collected $1.07
Paid $1.00
Profit $0.07
If Bob wins
Collected $1.07
Paid Bob YES $1
Profit $0.07

Same.

If Carol wins
Collected $1.07
Paid Carol YES $1
Profit $0.07

Same.

If David wins
Collected $1.07
Paid David YES $1
Profit $0.07

Same.

Why this works

You are not forecasting who wins.

You are saying:

The market is overpricing the total probability mass.

If exactly one candidate can win, the total probability should be:

100%

But the market is pricing it at:

107%

So you sell the excess.

Opposite case: underpriced outcome set

Now suppose the YES asks are:

Alice YES ask: 0.44
Bob YES ask: 0.28
Carol YES ask: 0.15
David YES ask: 0.06

Sum:

0.44 + 0.28 + 0.15 + 0.06 = 0.93

Now the full set costs:

$0.93

but one of them must pay:

$1.00

So your system buys all YES outcomes:

Buy Alice YES @ 0.44
Buy Bob YES @ 0.28
Buy Carol YES @ 0.15
Buy David YES @ 0.06

Cost:

$0.93

Resolution payout:

$1.00

Profit:

$0.07
Where “negative risk” enters

On Polymarket, some multi-outcome event groups support special mechanics where holding certain NO positions can be transformed into the equivalent exposure across other YES positions.

Intuition:

NO on Alice
≈ YES on everyone except Alice

If the event is cleanly mutually exclusive.

So if there are 4 candidates:

Buying Alice NO
≈ buying Bob YES + Carol YES + David YES

This can create additional arbitrage opportunities when:

Alice NO price

does not match:

Bob YES + Carol YES + David YES
Practical system scenario

Your agent scanner runs every few seconds across grouped markets.

It builds a dependency graph:

Election Nomination Event
├── Alice wins
├── Bob wins
├── Carol wins
└── David wins

Then it asks:

Are these outcomes mutually exclusive?
Are they collectively exhaustive?
Do all markets share the same resolution criteria?
Are they marked negative-risk eligible?
Are bid/ask prices inconsistent?

Only if the answer is yes does it trade.

CLOB v2 implementation shape

Each candidate YES is a separate token.

const aliceMarket = await client.getClobMarketInfo(ALICE_CONDITION_ID);
const bobMarket = await client.getClobMarketInfo(BOB_CONDITION_ID);
const carolMarket = await client.getClobMarketInfo(CAROL_CONDITION_ID);
const davidMarket = await client.getClobMarketInfo(DAVID_CONDITION_ID);

const aliceYes = aliceMarket.t.find((x: any) => x.o === "Yes").t;
const bobYes = bobMarket.t.find((x: any) => x.o === "Yes").t;
const carolYes = carolMarket.t.find((x: any) => x.o === "Yes").t;
const davidYes = davidMarket.t.find((x: any) => x.o === "Yes").t;

Fetch books:

const books = await Promise.all([
client.getOrderBook(aliceYes),
client.getOrderBook(bobYes),
client.getOrderBook(carolYes),
client.getOrderBook(davidYes),
]);

const bids = books.map(bestBid);
const asks = books.map(bestAsk);
Detect overpriced basket

Use bids because you are selling.

const sellBasketValue =
bids[0].price +
bids[1].price +
bids[2].price +
bids[3].price;

if (sellBasketValue > 1.00 + MIN_EDGE) {
await sellAllYesOutcomes();
}

Example:

sellBasketValue = 1.07
MIN_EDGE = 0.02
Trade = yes
Detect underpriced basket

Use asks because you are buying.

const buyBasketCost =
asks[0].price +
asks[1].price +
asks[2].price +
asks[3].price;

if (buyBasketCost < 1.00 - MIN_EDGE) {
await buyAllYesOutcomes();
}
Execution sketch
async function sellAllYesOutcomes(outcomes: OutcomeQuote[], size: number) {
for (const o of outcomes) {
const signed = await client.createOrder(
{
tokenID: o.yesToken,
side: Side.SELL,
price: o.bestBid,
size,
},
{
tickSize: o.tickSize,
negRisk: o.negRisk,
}
);

    await client.postOrder(signed, OrderType.FOK);

}
}

In practice, this needs strong safeguards because the orders are not truly atomic at the API level.

The main danger: partial execution

Suppose you intend:

Sell Alice @ 0.48
Sell Bob @ 0.34
Sell Carol @ 0.17
Sell David @ 0.08

Expected collection:

1.07

But only these fill:

Sell Alice @ 0.48
Sell Bob @ 0.34

Now you have not sold the whole basket.

You are exposed to:

Alice/Bob losing while Carol/David wins

That means your “risk-free” arbitrage has turned into a directional position.

Safeguards
Risk Mitigation
Partial fill Use FOK where possible
One leg moves Recheck books immediately before each order
Rule mismatch Require same event group + same resolution source
Not collectively exhaustive Add residual “other” risk discount
Candidate withdrawal edge case Parse rules carefully
Fees/slippage Require edge buffer
Market not negative-risk eligible Treat as soft cross-market arb, not hard arb
More realistic advanced edge

Now consider two markets:

Will Candidate A win the presidency?
Will Candidate A win the popular vote?

Retail traders may treat them as similar.

But they are not equivalent.

Your system reads the rules and says:

Presidency = Electoral College outcome
Popular vote = national vote total

So:

A can win presidency and lose popular vote
A can win popular vote and lose presidency

Therefore:

These are correlated, not identical.

This is not hard arbitrage. It is relative-value trading.

Example relative-value trade

Market prices:

A wins presidency: 0.52
A wins popular vote: 0.51

Your model says:

If A wins popular vote, probability A wins presidency = 0.78
But A can lose popular vote and still win presidency.

After polling and electoral map modeling:

Fair presidency probability = 0.58
Fair popular vote probability = 0.50

Action:

Buy A presidency YES
Maybe sell / avoid popular vote YES

This is no longer pure arbitrage. It is:

cross-market relative value
What your agent does

The LLM/rule agent is especially useful here.

It checks:

Are these markets asking the same logical question?
Do they resolve from the same source?
Are outcomes mutually exclusive?
Are outcomes collectively exhaustive?
Are there edge cases?
Is negative risk enabled?

Example schema:

type MarketRelationship = {
market_a: string;
market_b: string;
relationship:
| "IDENTICAL"
| "MUTUALLY_EXCLUSIVE"
| "COLLECTIVELY_EXHAUSTIVE_SET"
| "SUBSET"
| "SUPERSET"
| "CORRELATED_ONLY"
| "UNRELATED";
confidence: number;
hard_arbitrage_allowed: boolean;
reason: string;
rule_mismatch_risks: string[];
};
Agent workflow

1. Discover event group
2. Extract all related markets
3. Parse resolution rules
4. Classify logical relationships
5. Fetch YES/NO books
6. Compute basket sums
7. Check negative-risk eligibility
8. Estimate executable edge after fees/slippage
9. Submit multi-leg orders
10. Reconcile fills
11. Hedge incomplete basket immediately
    Core pseudocode
    async function scanCrossMarketArb(eventGroup: EventGroup) {
    const relationships = await classifyEventRelationships(eventGroup);

if (!relationships.collectivelyExhaustive) return;
if (!relationships.mutuallyExclusive) return;
if (relationships.ruleRisk > MAX_RULE_RISK) return;

const outcomeBooks = await fetchOutcomeBooks(eventGroup);

const sellValue = sum(outcomeBooks.map(o => o.yesBestBid));
const buyCost = sum(outcomeBooks.map(o => o.yesBestAsk));

if (sellValue > 1 + MIN_EDGE) {
await executeSellBasket(outcomeBooks);
}

if (buyCost < 1 - MIN_EDGE) {
await executeBuyBasket(outcomeBooks);
}
}
Mental model

Directional trading says:

I know the probability better.

Market making says:

I earn the spread.

Parity arbitrage says:

YES + NO is mispriced.

Cross-market arbitrage says:

The logical universe of outcomes is mispriced.

You are trading the structure of the event itself.

4.
