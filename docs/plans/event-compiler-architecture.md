---
type: Plan
title: Event Compiler - research, dynamic data engineering and probability modeling architecture
description: The older, more comprehensive plan. Compiles an ambiguous market into a forecastable object through research, a knowledge graph, sandboxed feature engineering, probability runs, recommendations, approval and monitoring.
resource: https://github.com/jbell-rusty-vantage/prediction-and-public-markets-trading-system/blob/main/services/research-services/.cursor/architecture_proposals/research_and_probability_model_agent_workflows_sandboxed_with_monitoring_and_decision_update_research.md
tags: [plan, research, data-engineering, feature-engineering, probability-model, monitoring, polymarket, temporal, supabase]
plan_id: event-compiler
plan_status: draft
plan_role: reference-architecture
date: 2026-05-08
venues: [polymarket]
implementation_state: design only; no pipeline code exists
supersedes_in_scope: [event-compiler-sandboxed-base]
superseded_by_in_scope: [system-draft-v0.1 for execution, accounting, API and runtime]
related_plans: [system-draft-v0.1]
repo_files:
  - services/research-services/.cursor/architecture_proposals/research_and_probability_model_agent_workflows_sandboxed_with_monitoring_and_decision_update_research.md
  - services/research-services/.cursor/architecture_proposals/research_and_probability_model_agent_workflows_sandboxed.md
open_decisions:
  - Minimum generic event schema across legal, sports, politics, business, crypto, macro, culture
  - JSONB versus typed columns, and governance of dynamic extraction schemas
  - Sandbox autonomy and allowed package installs in production
  - Minimum viable calibration framework, and how uncertainty affects sizing and rule ambiguity is priced
  - Which graph patches and recommendation changes need human approval versus notification
  - Default monitoring cadence, budget allocation, trigger dedupe, automatic termination
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
sources:
  - id: proposal-monitoring
    resource: ../../services/research-services/.cursor/architecture_proposals/research_and_probability_model_agent_workflows_sandboxed_with_monitoring_and_decision_update_research.md
    title: Polymarket Event Compiler (with monitoring and decision-update research), about 3,700 lines
    last_modified: 2026-05-08T00:00:00Z
  - id: proposal-base
    resource: ../../services/research-services/.cursor/architecture_proposals/research_and_probability_model_agent_workflows_sandboxed.md
    title: Event Compiler base proposal (sections 1-23 of the longer file)
    last_modified: 2026-05-07T00:00:00Z
---

# Role in the repository

This is the **deep design for dynamic data analysis**: how an unfamiliar market becomes a structured, forecastable and auditable object. The Nov 2026 [system draft](prediction-market-system-draft.md) governs product, execution, accounting and runtime. This plan supplies the research, extraction, data-engineering and modeling depth that the draft only sketches as "missions and experiments".[^proposal-monitoring]

The source files live under `services/research-services/.cursor/architecture_proposals/`.

# Core idea

An event market must be **compiled** before it can be forecast:

```text
Event -> Resolution semantics -> Forecast targets -> Research plan -> Evidence ledger
      -> Entity/event graph -> Feature frame -> Probability run -> Recommendation
      -> Human approval -> Monitor until resolution -> Refresh -> Re-recommend -> Outcome learning
```

# Four state layers (the central separation)

| Layer | Holds |
| --- | --- |
| World state | entities, events, documents, relationships (real-world truth, kept separate from market resolution) |
| Research state | reports, evidence, research runs, source maps |
| Feature engineering state | extraction schemas, temporary features, feature frames, ETL outputs |
| Modeling and decision state | probability runs, recommendations, approvals, monitoring runs |

# Design principles to keep

- Separate real-world truth from the market's resolution rule.
- Research and modeling run as a **dual loop**: modeling can send `MissingDataRequest` back to research.
- Agents emit **typed artifacts**, not prose. The LLM must not silently become the probability model.
- Complete data-engineering autonomy requires a **sandbox runtime** with provenance for every derived feature.

# Workflows and agents (sections 5, 16-18)

EventSelection, ResolutionAnalysis, ForecastSpec, ResearchPlanning, SourceDiscovery, EvidenceExtraction, KnowledgeGraphUpdate, DataEngineering, Modeling, Recommendation, Approval. Key artifacts: `ForecastSpec` (bridge from research to modeling), `FeatureSpec`, `ETLTaskPlan`, `MissingDataRequest`, `FeatureFrame` (bridge from data engineering to probability), `ProbabilityRun` with components (the auditable forecast), `Recommendation` (decision artifact), approval record.

# Monitoring and re-decision (sections 24-35, added in the later file)

Recommendation states and routing, a trade-intent abstraction, a time frame of interest, a monitoring plan with scheduled and event-driven research and modeling runs, budget governance, new research mission compilation, a re-decision loop, monitoring reports, stop conditions.

# Implementation tracks

- **Local Cursor sandbox first** (section 22 and 36), then production on Temporal for durable orchestration, OpenAI Agents SDK for agents, FastAPI as the control surface, Postgres as system of record, S3 for artifacts (sections 23 and 37).
- Section 0 plans database development on Supabase. The free Supabase project is not currently functional and will be replaced, so treat all Supabase references as pending a new project. See [research-services](../services/research-services.md).

# Reconciling with the system draft

| Topic | Event Compiler | System draft (governing) |
| --- | --- | --- |
| Venue | Polymarket | Kalshi first, Polymarket second via adapter |
| Orchestration | Temporal, OpenAI Agents SDK, FastAPI | Eve on Vercel, job table with leases and outbox, adapters for Eve, OpenAI and Claude |
| Storage | Postgres plus S3, knowledge graph | PostgreSQL plus object storage, versioned JSONB rules |
| Execution and accounting | Trade-intent abstraction only | Full reservation, outbox, reconciliation and ledger design |

When they disagree, follow the draft for runtime and execution, and mine this plan for the extraction schemas, feature engineering, modeling tiers and monitoring loop.

[^proposal-monitoring]: Research-services architecture proposal, 8 May 2026, 44 sections.
