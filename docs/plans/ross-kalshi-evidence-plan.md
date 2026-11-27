---
type: Plan
title: Ross Kalshi production evidence plan (KXBTC15M)
description: Executed, budget-capped live experiment that collected evidence about minimum order size, same-price fill fee grouping and terminal fee residue on Kalshi, with a private ledger and a shareable report.
resource: ../../services/kalshi-client/LIVE-EVIDENCE-PLAN.md
tags: [plan, kalshi, ross, execution, fees, evidence, kxbtc15m]
plan_id: ross-kalshi-evidence
plan_status: executed
plan_role: venue-specific
date: 2026-11-25
venues: [kalshi]
budget: { cap_usd: 10.00, real_spend_usd_including_fees: 4.1767, module_reservation_usd: 8.40, note: cumulative cap, never replenished from proceeds }
outcome: All six attempts terminal; one 0.01 order accepted and canceled; five executions; no partial-fill terminal case observed
related_plans: [system-draft-v0.1]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
verified:
  - { by: process:node-test-experiment.test.cjs, at: 2026-11-27T21:00:00Z }
sources:
  - id: plan
    resource: ../../services/kalshi-client/LIVE-EVIDENCE-PLAN.md
    title: Production evidence plan
  - id: results
    resource: ../../services/kalshi-client/ROSS-RESULTS-2026-11-25.md
    title: Bitcoin 15-minute market production findings for Ross
  - id: handoff
    resource: ../../services/kalshi-client/EXECUTION-HANDOFF.md
    title: Execution handoff 25 November 2026
  - id: experiment
    resource: ../../services/kalshi-client/EXPERIMENT.md
    title: Experiment implementation notes
---

# Objective

Obtain evidence about **a particular order**, not demonstrate profitability. The user's ceiling is $10 total including fees, treated as cumulative spend and never replenished from sale or settlement proceeds.[^plan]

# Cases planned

| Case | Question | Result on 2026-11-25 |
| --- | --- | --- |
| A. Original 0.01 acceptance | Can an original order of exactly 0.01 contract be submitted? | **Yes**, on KXBTC15M-26NOV251515-15 at $0.01: HTTP 201, then canceled. Acceptance only; not a universal minimum[^results] |
| B. Same-price matches | Are several fills at one price fee-calculated per fill or combined? | **Not distinguishable.** Every execution was a single fill on its order |
| C. Terminal residue | Full fill, partial then cancel, partial then expiry | **Only the full-fill case observed.** No partial terminal case. A $0.017 taker fee reconciled to cash; maker fills showed zero fees |

# Outcome and limits

- Six live orders, five executions, real cumulative spend including fees $4.1767. The module still reserves $8.40 conservatively against its $10 cap.[^handoff]
- This demonstrates agent-invoked live execution with a persistent budget. It is **not** qualification of an unattended trading system.
- No single-account experiment establishes exchange-wide residual disposition or both precision policies.

# Operating rules that still apply

- Do not clear or reset `.private-evidence/ledger.json`; do not recycle proceeds.
- Only one executor may run. An unresolved attempt blocks new creates; reconcile by client order ID, never replay a create.
- A crash leaves `run.lock`; verify no executor is active before removing it.
- `.private-evidence/`, `.env*`, signed headers, the private key and `SESSION-CONTEXT.md` are private and gitignored.
- Safe refresh path: `node --env-file=.env ross-snapshot.cjs` then `node ross-report.cjs`. `ross-snapshot.cjs` **overwrites** `ROSS-EVIDENCE-2026-11-25.json`, so run it deliberately. Routine inspection should use the read helper in [Kalshi client](../services/kalshi-client.md).

# How it feeds the system draft

It is the first real exercise of the draft's Kalshi execution requirements: exact decimal serialization, client order IDs persisted before sending, reconcile-before-retry, fee reading from the series record, and per-exchange-index balances. See [system draft](prediction-market-system-draft.md), section 5.

[^plan]: LIVE-EVIDENCE-PLAN.md, section "Before any write".
[^results]: ROSS-RESULTS-2026-11-25.md, table of six orders.
[^handoff]: EXECUTION-HANDOFF.md.
