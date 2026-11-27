1. MARKET MAKING + REWARD FARMING
   Scenario: “Will Candidate X win the election?”

Market state

YES: 0.57 / NO: 0.44 (spread ~1–2 cents)
Liquidity rewards active
Moderate volatility, no breaking news
What your system sees
Midpoint = 0.505 (roughly)
Spread = ~1–2 cents
Reward APR = high (based on scoring rules)
Order book is thin on both sides
Strategy in action

Your bot posts:

BUY YES @ 0.56
SELL YES @ 0.58

and also:

BUY NO @ 0.42
SELL NO @ 0.44

You’re making both sides of the market.

What happens next
Case A: Normal flow
Someone hits your BUY → you now own YES at 0.56
Later someone lifts your SELL → you exit at 0.58

Profit:

0.02 per share (spread capture)

- liquidity rewards rebate
  Why this works

From the taxonomy:

“Spread capture + rebate capture”

You are not predicting outcomes. You are:

Selling immediacy
Earning spread
Farming incentives
Where it breaks (very important)

Breaking news hits:

Candidate scandal → YES drops from 0.57 → 0.40 instantly

Your inventory:

You bought YES at 0.56
Now worth 0.40

Loss = -0.16

This is:

“Adverse selection”

Mental model

You are:

a casino, not a bettor

2. INTRA-MARKET PARITY ARBITRAGE
   Scenario: “Will it rain tomorrow in NYC?”

Binary market:

YES
NO
Market state (mispriced)
YES = 0.62
NO = 0.43
Sum = 1.05

This is impossible because:

YES + NO must equal 1 at resolution
What your system does

Exploit the inconsistency:

Step 1

Sell YES at 0.62
Sell NO at 0.43

You now collected:

0.62 + 0.43 = 1.05
At resolution

Only one side pays out:

If YES wins → you pay 1
If NO wins → you pay 1
Profit
Collected: 1.05
Paid: 1.00
Profit: 0.05 (risk-free)
Why this works

From the doc:

“Complementary Yes and No claims sum to one dollar”

This is pure structural arbitrage.

Where it breaks
Fees eat the edge
You can’t fill both legs
Market moves mid-execution

This is called:

“legging risk”

Mental model

You are:

enforcing mathematical consistency

3. NEGATIVE RISK / CROSS-MARKET ARBITRAGE
   Scenario: “Who will win the election?”

Markets:

Candidate A wins
Candidate B wins
Candidate C wins
Market prices
A = 0.50
B = 0.40
C = 0.20

Sum = 1.10 ← impossible
Strategy

Sell all outcomes:

Sell A @ 0.50
Sell B @ 0.40
Sell C @ 0.20
Total collected = 1.10
At resolution

Only ONE candidate wins → you pay 1

Profit
1.10 - 1.00 = 0.10
Why this works

From the doc:

“Logical inconsistencies across mutually exclusive outcomes”

More advanced version (real edge)

Markets that look related but aren’t identical:

“Candidate A wins popular vote”
“Candidate A wins presidency”

Retail treats them as identical → they’re not.

Your system:

Parses rule text
Detects differences
Prices correlation properly
Where it breaks
Rule mismatch
Different resolution sources
Edge case (e.g. electoral vs popular vote divergence)

From doc:

“Rules and official clarifications control resolution”

Mental model

You are:

trading logic, not probability

4. EVENT-DRIVEN TRADING (LLM-ASSISTED)
   Scenario: Fed rate decision market

Market:

“Will Fed cut rates before September?”

Market state
YES = 0.35
NO = 0.65
Event occurs

Fed statement released.

Your system:

Ingests text instantly
LLM parses:

- "committee anticipates easing..."
- "inflation trending downward"
  Converts to probability shift:
  Old implied: 35%
  New estimate: 55%
  Trade

Immediately:

Buy YES @ 0.36–0.40
Market reaction

Retail + slower bots react → price moves:

0.35 → 0.55
Profit
~0.15–0.20 per share
Why this works

From doc:

“Faster or better interpretation of new information”

Where it breaks
Fake news
Misinterpretation
Market already priced it
Mental model

You are:

competing on information latency + interpretation quality

5. TIME-DECAY / PRE-RESOLUTION
   Scenario: “Will bill pass by June 1?”

Date: May 30
No vote scheduled

Market state
YES = 0.20
NO = 0.80
What your system sees
Only 2 days left
No scheduled vote
Historical probability ≈ near zero
Strategy

Sell YES:

Sell YES @ 0.20
Outcome
No vote happens → resolves NO
Profit
Collected: 0.20
Paid: 0.00
Profit: 0.20
Why this works

From doc:

“Collapse of uncertainty as resolution approaches”

Where it breaks
Surprise vote
Rule nuance (“introduced” vs “passed”)
Late-breaking news
Mental model

You are:

exploiting time + process constraints

6. RESOLUTION EDGE CASE (HIGH RISK, HIGH EDGE)
   Scenario: Ambiguous wording

Market:

“Will Elon Musk step down as CEO in 2026?”

Hidden rule nuance

Resolution source:

SEC filing required
Not just announcement
Market mispricing

Retail thinks:

Tweet = stepping down

Price:

YES = 0.70
Your system

Reads rules:

Requires formal filing
Strategy

Sell YES @ 0.70

Outcome
Musk tweets but no filing
Market resolves NO
Profit
0.70 per share
Why this works

From doc:

“Rules pages define outcome, not title alone”

Where it breaks
Rule clarification changes
Dispute
Unexpected formal action
Mental model

You are:

trading legal definitions, not reality
