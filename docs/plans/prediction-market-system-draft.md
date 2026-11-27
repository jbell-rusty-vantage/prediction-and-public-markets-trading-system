---
type: Plan
title: Prediction market and public market system - draft specification v0.1
description: The cross-venue system design (Kalshi first, Polymarket ready) for research missions, forecasts, approved proposals, execution and accounting. This is the governing design document.
resource: ../Prediction-Market-System-Draft.docx
tags: [plan, system-design, kalshi, polymarket, governing-document]
plan_id: system-draft-v0.1
plan_status: draft
plan_role: governing
date: 2026-11-26
audience: [John Bell, Ross]
venues: [kalshi, polymarket]
first_release_boundary: Binary event contracts on Kalshi; one fully exercised strategy for KXBTC15M plus a generic path for other questions
supersedes_in_scope: []
related_plans: [event-compiler-architecture, ross-kalshi-evidence-plan]
open_decisions:
  - Locate the exact Eve demo revision and test its dynamic child behavior
  - Confirm benchmark (BRTI) access, history depth and permitted retention per setup
  - Agree with Ross on max exposure, exit preferences, approval expiry, minimum net edge, away behavior
  - Measure what fraction of proposals are still executable after a human responds (decides whether the 15-minute strategy is usable)
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
sources:
  - id: draft-docx
    resource: ../Prediction-Market-System-Draft.docx
    title: Prediction market research and trading - draft system specification v0.1
    author: human:john-bell
    last_modified: 2026-11-26T00:00:00Z
---

# What this document is

The special document of this repository. It is not tied to Kalshi or Polymarket: it designs a **research-and-decision system for prediction markets that can extend to public markets**, with venues behind an adapter. The summary below is a navigation aid. The `.docx` is authoritative.[^draft-docx]

# The product in one paragraph

An operator asks "Is the next Bitcoin window worth researching, and if I hold YES is there a reason to sell?". The system resolves the exact contract, versions its interpretation of the rule, records the evidence available at that moment, and returns one of: a research brief, keep watching, hold, or a **time-limited entry or exit proposal**. A human approves and submits through the app, authorizes the execution service, or trades directly on the venue and reconciles the fill afterward. Selecting a market or agreeing to research grants **no order authority**.

# Architecture decisions recorded in the draft

| Area | Decision |
| --- | --- |
| Runtime | TypeScript application with Eve on Vercel, PostgreSQL for records and transactions, object storage for research and replay artifacts, a persistent market-data worker |
| Agents | One deployment, one goal-directed session per mission. `AgentRunSpec` carries objective, scope, provider/model, skills, MCP connections, tool allowlist, sandbox, child specs, output schema, budgets. Adapters: Eve, direct OpenAI Responses, direct Claude Messages |
| Determinism | BTC probability calculation, order pricing, approval checks and submission are deterministic code, not model output |
| Venue contract | `VenueAdapter`: discover, getRules, getDepth, subscribe, getBalances, getPositions, placeLimit, cancel, getOrders, getFills, getSettlements |
| Signing | Order signing lives in a scoped service reachable only with a validated execution intent. Exchange keys never enter model context |
| Database | PostgreSQL as system of record (approval, reservation and order intent in one transaction), JSONB for versioned rules and provider payloads, NUMERIC for money |
| Surfaces | Versioned HTTP API as the common contract, MCP tools, a versioned agent skill, a three-view dashboard (interview and watches, decision view, portfolio and trace) |
| Failure posture | A model or batch-provider outage must leave existing positions visible and resting orders reviewable and cancellable |

# Core mechanisms worth remembering

- **Contract resolution.** Fetch the venue's ticker record and terms at runtime, archive them, bind the interpretation to their digest. Ambiguity becomes an open question, not a guess.
- **BTC 15-minute target.** For a verified 60-sample closing window with threshold K and observed sum S after m samples, the remaining samples must average at least (60K - S)/(60 - m) for YES. Equality counts as YES in the published instance. Mark observations incomplete when samples or precision are uncertain.
- **Direction mapping.** Binary books are single-book YES prices. A NO bid of 0.44 implies a YES ask of 0.56. Buy NO and sell YES can share a book direction, so store economic intent and reserve held units so a close cannot open the opposite position. Test all four mappings.
- **Proposal envelope.** Reason, rule version, research result, probability with uncertainty range, executable depth, net edge after fees, portfolio effect, max loss, hold/exit alternatives, account, environment, side, open/reduce, quantity cap, limit, time in force, expiry, policy version, invalidation conditions. Approval binds to the exact digest, actor and mode. Material edits supersede the revision and require re-approval.
- **Execution protocol.** One transaction: check approval and expiry, serialize reservations, reserve cash or inventory, insert a unique order intent and outbox job. Persist a client order ID before signing. After a timeout, mark submission uncertain, keep the reservation, reconcile by known IDs before any retry. Apply fills once per account and venue fill ID.
- **Accounting.** Immutable cash and inventory movements, FIFO lots, mark-to-executable-exit. Score the forecast against official resolution separately from realized P&L.
- **Polymarket extension.** Requires an adapter conformance suite (discovery, outcomes, side/price conversion, tick/size, auth, fees, execution, settlement). Cross-venue routing is a separate future decision.

# Delivery sequence

1. Read-only vertical slice (resolve a BTC ticker, capture terms and threshold, persist a BRTI window and synchronized book, open the trace)
2. Research and forecasting (reproducible forecast from an immutable dataset, replay edge cases, one non-crypto fixture)
3. Watches and proposals (dedupe, supersession, stale approvals cannot submit)
4. Demo trade lifecycle (all four direction mappings, duplicate approval, timeout, partial fill plus cancel, settlement, reconciliation)
5. Agent adapter parity (same mission through Eve, OpenAI and Claude; batch shuffle and partial failure)
6. Production readiness and second venue (shadow live data, measure latencies, agree freshness limits, inventory Polymarket interfaces)

# How this repository relates to the draft

| Draft concept | Where it exists today |
| --- | --- |
| Kalshi adapter, order and fill reads, fee evidence | [Kalshi client](../services/kalshi-client.md): slim scripts, one live evidence experiment, read helper `kalshi-read.cjs` |
| Polymarket adapter ("user-reported capabilities" in the draft) | [Polymarket MCP server](../services/polymarket-mcp.md): 64 tools; read paths verified 2026-11-27, Data API tools broken by the v1 retirement |
| Research missions, data engineering, probability model | Not built. Designed in [Event Compiler architecture](event-compiler-architecture.md); [research-services](../services/research-services.md) holds only scaffolding |
| Venue-fee and rounding evidence for the Ross experiment | [Ross Kalshi evidence plan](ross-kalshi-evidence-plan.md) |

Nothing from sections 3, 4, 6 and 7 of the draft (missions, runtime, schema, API/dashboard) exists as code yet. The read-only slice (increment 1) is the next proof, and it depends on benchmark access that is still an open decision.

[^draft-docx]: Prediction market research and trading, draft system specification, 26 November 2026, v0.1.
