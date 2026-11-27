SCENARIO: MULTI-OUTCOME EVENT (ELECTION)

Event group:

Who will win the election?

Markets (each is binary internally):

A wins (YES / NO)
B wins (YES / NO)
C wins (YES / NO)
D wins (YES / NO)
INITIAL MARKET STATE
A YES = 0.40
B YES = 0.35
C YES = 0.20
D YES = 0.05

Sum:

1.00 (reasonable)
EVENT OCCURS (THE CATALYST)

Breaking news:

Major debate performance by Candidate A
Strong polling shift post-debate
YOUR SYSTEM PIPELINE (REALISTIC)
Step 1 — Trigger fires
Trigger: debate finished + polling release detected
Step 2 — LLM research agent runs

It ingests:

debate transcript
polling data
analyst commentary
historical debate impact
Step 3 — Structured extraction

LLM produces something like:

{
"candidate_A": {
"debate_performance": "strong",
"poll_shift": "+6%",
"momentum": "positive"
},
"candidate_B": {
"debate_performance": "weak",
"poll_shift": "-3%",
"momentum": "negative"
}
}
Step 4 — Probability model updates

Your forecasting layer converts this into:

A: 0.40 → 0.55
B: 0.35 → 0.25
C: 0.20 → 0.15
D: 0.05 → 0.05
THIS IS THE CRITICAL MOMENT

You now compare:

MODEL vs MARKET
Candidate Market Model Edge
A 0.40 0.55 +0.15
B 0.35 0.25 -0.10
C 0.20 0.15 -0.05
D 0.05 0.05 0
TRADING DECISIONS
Primary trade (strongest signal)
Buy A YES (undervalued)
Secondary trades (optional but powerful)
Sell B YES (equivalent to Buy B NO)
Sell C YES

This creates a portfolio, not just one trade.

EXECUTION IN PRACTICE (CLOB v2 SHAPE)
// Buy A YES
await placeOrder({
tokenID: A_yes,
side: Side.BUY,
price: 0.41, // slightly above best ask to ensure fill
size: 1000,
type: "FAK"
});

// Sell B YES
await placeOrder({
tokenID: B_yes,
side: Side.SELL,
price: 0.34,
size: 800,
type: "FAK"
});

// Sell C YES
await placeOrder({
tokenID: C_yes,
side: Side.SELL,
price: 0.19,
size: 500,
type: "FAK"
});
WHY MULTI-OUTCOME IS POWERFUL

Instead of:

“I think A wins”

You are saying:

“The entire probability distribution is wrong”

This lets you:

long undervalued outcomes
short overvalued outcomes
balance risk across the full event
WHAT HAPPENS NEXT

Market reacts over minutes/hours:

A: 0.40 → 0.52
B: 0.35 → 0.28
C: 0.20 → 0.16
YOUR PnL
A position
Buy @ 0.40 → Sell @ 0.52 = +0.12
B position
Sell @ 0.35 → Buy back @ 0.28 = +0.07
C position
Sell @ 0.20 → Buy back @ 0.16 = +0.04
TOTAL EFFECT

You captured:

Distribution shift

Not just a single bet.

RISK MANAGEMENT (VERY IMPORTANT)
Risk 1 — False signal

LLM misinterprets debate → model wrong

Risk 2 — Already priced in

Market already moved before you

Risk 3 — Overconfidence

You overweight A too aggressively

Risk 4 — Correlation mistakes

C and D might not move independently

PORTFOLIO THINKING

Your system should think like:

Total probability must = 1

So when A increases:

Others must decrease

This creates natural hedging opportunities.

ADVANCED VERSION (IMPORTANT)

Instead of trading raw probabilities, your system can:

Normalize distribution
probs = {
"A": 0.55,
"B": 0.25,
"C": 0.15,
"D": 0.05
}

# ensure sum = 1

normalize(probs)
Compare to market distribution
edge = model_probs - market_probs
Allocate capital proportionally
for candidate in candidates:
if edge[candidate] > threshold:
buy(candidate)
elif edge[candidate] < -threshold:
sell(candidate)
KEY INSIGHT

Binary event thinking:

YES vs NO

Multi-outcome thinking:

Probability distribution over outcomes
MENTAL MODEL

You are no longer:

“betting on A”

You are:

“rebalancing the market’s probability distribution”
ONE SENTENCE SUMMARY

Multi-outcome event-driven trading uses new information to update the entire probability distribution across all outcomes, then buys undervalued outcomes and sells overvalued ones to capture the market’s delayed repricing.

If you want next

We can go deeper into:

How to size positions across multiple outcomes (portfolio optimization)
How to calibrate LLM probabilities into real distributions
How to combine this with arbitrage (very powerful hybrid)
How to backtest this strategy realistically
