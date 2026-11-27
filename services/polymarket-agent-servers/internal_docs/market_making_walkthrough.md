Yes. Here is a more realistic market-making + reward-farming scenario framed as what you and your agentic system would actually do.

Assume this is illustrative SDK-shaped code, not copy/paste production code. Polymarket’s current docs specify CLOB v2 packages as @polymarket/clob-client-v2 / py-clob-client-v2, with the v2 options-object constructor and updated order fields.

Scenario: election market maker

Market:

Will Candidate X win the election?
YES market: 0.56 bid / 0.58 ask
NO market: 0.42 bid / 0.44 ask

Your goal is not to predict the winner. Your goal is:

Earn spread + liquidity rewards
while avoiding getting stuck with toxic inventory.

1. Agent detects the opportunity

Your scanner sees:

Market liquidity: decent
Spread: 2 cents
Rewards: active
Volatility: low
Breaking news: none
Your inventory: flat

Decision:

Quote both sides. 2. System loads market/token info

In Polymarket CLOB, YES and NO are separate outcome tokens.

import { ClobClient, Side, OrderType } from "@polymarket/clob-client-v2";
import { Wallet } from "ethers";

const signer = new Wallet(process.env.PRIVATE_KEY!);

const client = new ClobClient({
host: "https://clob.polymarket.com",
chain: 137,
signer,
creds: {
key: process.env.POLY_API_KEY!,
secret: process.env.POLY_SECRET!,
passphrase: process.env.POLY_PASSPHRASE!,
},
signatureType: 2,
funderAddress: process.env.POLY_FUNDER!,
});

const market = await client.getClobMarketInfo(CONDITION_ID);

const yesToken = market.t.find((x: any) => x.o === "Yes").t;
const noToken = market.t.find((x: any) => x.o === "No").t;

const tickSize = String(market.mts);
const negRisk = false; 3. Agent computes fair value and quotes

Suppose your model says:

Fair YES probability = 0.57
Fair NO probability = 0.43

Your market-making logic quotes around fair value:

Buy YES below fair value: 0.56
Sell YES above fair value: 0.58

Buy NO below fair value: 0.42
Sell NO above fair value: 0.44 4. Agent places passive CLOB v2 orders

These are resting limit orders. You want to be maker, not taker.

async function placeMakerQuotes() {
const orders = [
{
label: "BUY_YES",
tokenID: yesToken,
side: Side.BUY,
price: 0.56,
size: 500,
},
{
label: "SELL_YES",
tokenID: yesToken,
side: Side.SELL,
price: 0.58,
size: 500,
},
{
label: "BUY_NO",
tokenID: noToken,
side: Side.BUY,
price: 0.42,
size: 500,
},
{
label: "SELL_NO",
tokenID: noToken,
side: Side.SELL,
price: 0.44,
size: 500,
},
];

for (const q of orders) {
const signed = await client.createOrder(
{
tokenID: q.tokenID,
side: q.side,
price: q.price,
size: q.size,
},
{ tickSize, negRisk }
);

    await client.postOrder(
      signed,
      OrderType.GTC,
      true // postOnly: reject if it would cross
    );

}
}

Polymarket orders are limit orders; GTC rests until cancelled, while FOK/FAK are immediate execution modes.

5. Normal profitable flow

Someone sells quickly into your bid:

Your BUY YES @ 0.56 fills for 500 shares.

You now hold:

+500 YES @ 0.56
Cost = $280

Later, someone buys quickly from your ask:

Your SELL YES @ 0.58 fills for 500 shares.

You exit:

Sell value = 500 × 0.58 = $290
Cost = 500 × 0.56 = $280
Gross PnL = $10

Plus rewards/rebates, if eligible.

6. Agent inventory logic

After the first fill, your agent does not blindly keep quoting. It adjusts.

function computeQuoteSkew(positionYes: number) {
if (positionYes > 0) {
return {
buyYesOffset: -0.02, // less eager to buy more YES
sellYesOffset: -0.01, // more eager to sell YES
};
}

if (positionYes < 0) {
return {
buyYesOffset: +0.01,
sellYesOffset: +0.02,
};
}

return {
buyYesOffset: 0,
sellYesOffset: 0,
};
}

If you are long YES, the system should:

lower or cancel YES bids
make YES asks more competitive
avoid accumulating more YES

This prevents market making from accidentally turning into a giant directional bet.

7. Adverse-selection event

Now the dangerous case.

A breaking headline appears:

Candidate X implicated in scandal.

Price moves:

YES fair value: 0.57 → 0.40

If your quotes remain live, informed traders hit your stale bids:

You buy YES @ 0.56
Market instantly reprices to 0.40
Loss = 0.16 per share

On 500 shares:

500 × 0.16 = $80 loss

That can wipe out many small spread wins.

8. Agent cancels quotes on news shock

Your system needs a kill switch.

async function onBreakingNews(event: NewsEvent) {
const relevance = await classifyNewsRelevance(event, {
marketQuestion: "Will Candidate X win the election?",
resolutionRules: market.rules,
});

if (relevance.severity === "HIGH") {
await client.cancelAll(); // or cancel market-specific orders
await markMarketAsUnsafe(CONDITION_ID, {
reason: relevance.summary,
cooldownMinutes: 30,
});
}
}

Operationally:

Breaking news detected
→ cancel resting orders
→ stop quoting
→ recompute fair value
→ resume only after spread/volatility normalize 9. What the LLM agent does here

For market making, the LLM is not estimating fair value every second. Its role is mainly:

news shock detection
rule interpretation
event relevance classification
risk escalation
human-readable explanation

Example output schema:

type MarketRiskAssessment = {
market_id: string;
relevant: boolean;
severity: "LOW" | "MEDIUM" | "HIGH";
likely_direction: "YES_UP" | "YES_DOWN" | "UNCLEAR";
confidence: number;
should_cancel_quotes: boolean;
cooldown_minutes: number;
rationale: string;
}; 10. Agent loop

The actual service loop looks like this:

while (true) {
const book = await client.getOrderBook(yesToken);
const inventory = await getInventory(CONDITION_ID);
const newsRisk = await getCurrentNewsRisk(CONDITION_ID);
const rewardState = await getRewardState(CONDITION_ID);

if (newsRisk.should_cancel_quotes) {
await cancelOpenQuotes(CONDITION_ID);
continue;
}

const fairYes = estimateFairValue(book, inventory, rewardState);

const quotes = buildQuotes({
fairYes,
inventory,
maxSpread: 0.03,
targetSize: 500,
rewardState,
});

await replaceQuotesIdempotently(CONDITION_ID, quotes);

await sleep(1000);
} 11. What makes this realistic

A naive bot says:

Spread is 2 cents → quote both sides forever.

A real institutional agent says:

Quote only when:

- spread is wide enough
- rewards justify capital
- inventory is controlled
- no relevant news shock exists
- order book is stable
- risk budget allows exposure

12. Final mental model

Market making is not:

“I think YES is right.”

It is:

“I will buy slightly cheap and sell slightly expensive,
repeatedly, while avoiding being the last person quoting stale prices.”

Your agent’s job is to:

quote → monitor fills → control inventory → detect toxicity → cancel fast
