# Polymarket Event Compiler: Architecture and Implementation Document

## 1. Purpose

This document specifies the architecture for a Polymarket-focused event intelligence, research, data engineering, probability modeling, and decision system.

The system is not merely a research assistant or a trading bot. It is an **Event Compiler**: a pipeline that converts an ambiguous real-world market into a structured, forecastable, model-ready, auditable object.

The initial implementation will run inside a Cursor sandbox. The production-grade version should mirror the same conceptual workflow using OpenAI Agents SDK agents and Temporal workflows for durable orchestration, retries, human-in-the-loop approval, and sandboxed execution.

---

## 2. Core Product Concept

### 2.1 Event Compiler

The Event Compiler takes a chosen Polymarket event and produces:

1. Market metadata
2. Resolution rule analysis
3. Forecast specification
4. Research plan
5. Source map
6. Evidence ledger
7. Entity and event graph patch set
8. Feature engineering plan
9. ETL task plan
10. Feature frame version
11. Probability run
12. Recommendation
13. Human approval or rejection record
14. Position and reasoning journal
15. Outcome-learning record

The key abstraction is that an event market must be compiled before it can be forecasted.

```text
Polymarket Event
  -> Resolution Semantics
  -> Forecast Targets
  -> Research Plan
  -> Evidence Ledger
  -> Entity/Event Graph
  -> Feature Frame
  -> Probability Run
  -> Recommendation
  -> Approval / Rejection
```

---

## 3. Design Principles

### 3.1 Separate real-world truth from market resolution

For every market, the system must distinguish:

```text
P(real_world_event_occurs)
P(market_resolves_yes_under_rules)
P(rule_dispute_or_ambiguity_changes_resolution)
P(position_has_positive_expected_value)
```

A market can be factually true but resolve NO, or factually ambiguous but resolve YES because of the specific resolution rules.

### 3.2 Research and modeling must be dual-loop

There are two planning loops:

```text
Research-first loop:
  What must we understand about this event?

Model-first loop:
  What data do our candidate probability algorithms require?
```

The system should not simply research first and model later, nor choose models blindly and force the research to fit them. It should create a Forecast Specification that reconciles both.

### 3.3 Agents produce typed artifacts, not just prose

Agents should output durable structured objects:

```text
ResolutionRuleAnalysis
ResearchPlan
SourceMap
EvidenceItems
GraphPatchProposal
FeatureSpec
ETLTaskPlan
FeatureFrameVersion
ProbabilityRun
Recommendation
```

Reports are useful, but typed artifacts are what make the system composable and testable.

### 3.4 The LLM should not silently become the probability model

Frontier models are excellent for:

- interpreting resolution rules
- extracting facts from documents
- generating research plans
- identifying missing data
- producing feature extraction functions
- synthesizing evidence
- generating counterarguments
- explaining model disagreement

But the numerical forecast should be represented as an explicit model run with components, weights, priors, assumptions, calibration state, uncertainty, and artifacts.

### 3.5 Complete data feature engineering autonomy requires a sandbox runtime

The DataEngineerAgent and ModelingAgent need the ability to:

- inspect schemas
- query databases
- read research reports
- generate extraction schemas
- write scripts
- install approved libraries
- build dataframes
- validate feature frames
- profile missingness
- run probability models
- save artifacts
- request additional research when needed

This should happen inside an isolated, versioned workspace.

---

## 4. High-Level System Architecture

```text
User chooses event
  -> EventSelectionWorkflow
  -> MarketIngestion
  -> ResolutionRuleAnalysis
  -> ForecastSpecGeneration
  -> ResearchPlanning
  -> SourceDiscovery
  -> EvidenceExtraction
  -> Entity/Event Graph Patch Proposal
  -> FeatureSpecGeneration
  -> ETL Planning
  -> Sandboxed Feature Engineering
  -> Probability Modeling
  -> Recommendation
  -> Human Approval / Rejection
  -> Position Journal
  -> Outcome Learning
```

### 4.1 Local Cursor sandbox version

The Cursor sandbox implementation should simulate the production system with:

```text
/scripts
  run_event_compiler.py
  run_resolution_analysis.py
  run_research_plan.py
  run_feature_engineering.py
  run_probability_model.py

/workspaces/probability_runs/{run_id}
  input/
  code/
  output/
  logs/
  environment/

/app
  agents/
  workflows/
  tools/
  schemas/
  persistence/
  runtime/
  models/
```

### 4.2 Production version

The production version should map the same concepts onto:

```text
OpenAI Agents SDK:
  specialist agents
  tools
  handoffs
  guardrails
  structured outputs
  tracing
  sandbox/harness execution

Temporal:
  durable workflows
  activities
  retries
  long-running execution
  human approval
  sandbox lifecycle control

AWS:
  ECS/EKS or Batch for workers
  RDS Postgres
  S3 artifact store
  Secrets Manager
  CloudWatch/OpenTelemetry
  VPC/network controls
```

---

## 5. Major Workflows

### 5.1 EventSelectionWorkflow

Selects or ingests a Polymarket event.

Outputs:

```text
MarketMetadata
RawMarketPayload
MarketSnapshot
```

### 5.2 ResolutionAnalysisWorkflow

Analyzes the exact resolution text and decomposes the market into resolution conditions.

Outputs:

```text
ResolutionRuleAnalysis
ResolutionCriteria
AmbiguityScore
RuleRiskScore
OfficialResolutionSource
```

Example from the conversation:

```text
Market: Elon Musk will win his case against Sam Altman.
Rule: YES if a court filing or resolution determines that Sam Altman owes money to Elon Musk or settles out of court with Elon.
```

The system must distinguish:

```text
P(court orders Sam to pay Elon)
P(Sam personally settles with Elon)
P(OpenAI or another party settles instead)
P(settlement wording satisfies the market rule)
P(case remains unresolved by market deadline)
P(Polymarket/UMA resolves YES)
```

### 5.3 ForecastSpecWorkflow

Produces the Forecast Specification, the central contract between research, knowledge graph, data engineering, and modeling.

Outputs:

```text
ForecastSpecification
ForecastTargets
CandidateModels
RequiredEvidence
RequiredFeatures
ResolutionAdjustedTargets
```

Example structure:

```json
{
  "market_question": "Will Elon Musk win his case against Sam Altman?",
  "forecast_targets": [
    "P_court_orders_money_to_elon",
    "P_sam_personally_pays_elon",
    "P_related_entity_settles_with_elon",
    "P_settlement_counts_under_resolution_rule",
    "P_case_unresolved_by_deadline",
    "P_market_resolves_yes"
  ],
  "candidate_models": [
    "market_implied_prior",
    "bayesian_hierarchical_legal_model",
    "survival_model",
    "gradient_boosted_tabular_model",
    "llm_evidence_updater",
    "calibration_layer"
  ]
}
```

### 5.4 ResearchPlanningWorkflow

Builds a staged and budgeted research plan.

Each stage has:

```text
inputs
budget
dependencies
tools_allowed
expected_artifacts
acceptance_criteria
stop_conditions
```

Example stages:

```text
Stage 0: Resolution rule analysis
Stage 1: Source discovery
Stage 2: Primary evidence collection
Stage 3: Comparative/base-rate research
Stage 4: Entity/event graph update
Stage 5: Data engineering
Stage 6: Probability modeling
Stage 7: Recommendation
```

### 5.5 SourceDiscoveryWorkflow

Discovers and ranks sources.

Outputs:

```text
SourceMap
SourceReliabilityScores
MissingSourceList
```

### 5.6 EvidenceExtractionWorkflow

Extracts claims, events, dates, entities, and source-backed evidence.

Outputs:

```text
EvidenceItems
EvidenceLedgerVersion
DocumentEntities
ClaimGraph
```

### 5.7 KnowledgeGraphUpdateWorkflow

The system should never let an LLM directly mutate the knowledge graph. It should produce graph patch proposals.

Flow:

```text
extract candidate entities/edges
query existing graph
dedupe/resolve aliases
attach evidence
score confidence
produce graph patch proposal
optionally require approval
commit accepted patches
```

Outputs:

```text
GraphPatchProposal
EntityMergeProposal
EdgeCreateProposal
KGSnapshotVersion
```

### 5.8 DataEngineeringWorkflow

This is the first difficult boundary.

The DataEngineerAgent must inspect:

```text
ForecastSpecification
ResolutionRuleAnalysis
EvidenceLedger
ResearchReports
KnowledgeGraphSnapshot
DatabaseSchema
AvailableFeatureRegistry
CandidateModelRegistry
```

Then produce:

```text
FeatureSpec
ETLTaskPlan
MissingDataRequests
DynamicExtractionSchemas
FeatureFrameVersion
```

### 5.9 ModelingWorkflow

The ModelingAgent takes a feature frame and produces a versioned probability run.

Outputs:

```text
ProbabilityRun
ProbabilityRunComponents
ModelArtifacts
ProbabilityRunReport
```

### 5.10 RecommendationWorkflow

Produces the final suggestion.

Inputs:

```text
ProbabilityRun
MarketSnapshot
LiquiditySnapshot
RiskPolicy
PortfolioState
ResolutionRisk
```

Outputs:

```text
Recommendation
SuggestedAction
SizingSuggestion
ReasoningSummary
ApprovalRequest
```

### 5.11 ApprovalWorkflow

Human accepts or rejects.

Outputs:

```text
ApprovalDecision
RejectionReason
PositionJournalEntry
```

---

## 6. Generalized Real-World Event Schema

The earlier entity/report/document/entity-edge schema is underfit. The system needs to generalize across:

- legal events
- sports events
- elections
- business events
- product launches
- geopolitical events
- macroeconomic events
- crypto events
- science/technology events
- cultural/media events

The correct approach is not to create hundreds of highly specific tables initially. Use a smaller set of general models with strong type enums, role enums, attributes JSON, and event participation structures.

### 6.1 Core entities

```text
entities
  id
  entity_type
  canonical_name
  aliases
  description
  attributes_json
  embedding
  source_confidence
  created_at
  updated_at
```

Recommended `entity_type` enum:

```text
person
organization
team
league
sport
product
asset
security
currency
place
jurisdiction
court
case
market
document
source
metric
concept
claim
policy
contract
competition
season
game
procedure
unknown
```

### 6.2 Events

Real-world events deserve their own table, not just an entity type.

```text
events
  id
  event_type
  title
  description
  status
  start_time
  end_time
  expected_resolution_time
  location_entity_id
  jurisdiction_entity_id
  attributes_json
  confidence
  created_at
  updated_at
```

Recommended `event_type` enum:

```text
legal_case
court_ruling
settlement
sports_game
sports_season
election
product_launch
earnings_release
regulatory_decision
geopolitical_action
military_conflict
macro_indicator_release
crypto_protocol_event
market_price_event
scientific_discovery
media_release
weather_event
policy_change
contract_execution
transaction
appointment
resignation
death
birth
merger_acquisition
fundraising
unknown
```

### 6.3 Entity-event participation

This is one of the most important tables.

```text
entity_event_roles
  id
  event_id
  entity_id
  role_type
  role_label
  side
  start_time
  end_time
  confidence
  evidence_item_ids
  attributes_json
```

Recommended `role_type` enum:

```text
plaintiff
defendant
judge
court
attorney
law_firm
regulator
candidate
incumbent
team
opponent
player
coach
league
issuer
buyer
seller
acquirer
target
founder
executive
board_member
sponsor
source
subject
observer
beneficiary
counterparty
victim
perpetrator
witness
unknown
```

This allows the same `person` entity to be:

```text
candidate in election event
CEO in organization event
plaintiff in legal event
player in sports event
subject in prediction market
```

### 6.4 Edges

Edges represent reusable world-state relationships.

```text
entity_edges
  id
  subject_entity_id
  predicate
  object_entity_id
  valid_from
  valid_to
  confidence
  evidence_item_ids
  attributes_json
  created_at
  updated_at
```

Recommended predicates:

```text
employed_by
founded
owns
controlled_by
member_of
plays_for
competes_in
located_in
regulated_by
represented_by
filed_against
presides_over
party_to
subsidiary_of
parent_of
partnered_with
opposes
supports
source_for
published_by
mentions
affects
causes
correlates_with
resolves_by
precedes
follows
same_as
alias_of
unknown
```

### 6.5 Documents

```text
documents
  id
  document_type
  title
  url
  source_entity_id
  published_at
  retrieved_at
  raw_text_uri
  normalized_text_uri
  metadata_json
  embedding
  content_hash
```

Recommended `document_type` enum:

```text
court_filing
court_order
docket_entry
settlement_notice
news_article
press_release
social_post
financial_filing
api_response
sports_box_score
statistical_table
market_snapshot
orderbook_snapshot
research_report
model_report
resolution_report
transcript
pdf
webpage
unknown
```

### 6.6 Claims and evidence

The evidence ledger should capture claims, not just documents.

```text
evidence_items
  id
  document_id
  claim_text
  normalized_claim
  claim_type
  subject_entity_ids
  event_ids
  polarity
  supports_target
  confidence
  source_reliability
  extracted_by_agent
  extraction_schema_id
  created_at
```

Recommended `claim_type` enum:

```text
fact
prediction
quote
legal_claim
procedural_update
statistical_observation
causal_claim
relationship_claim
market_data_point
resolution_relevant_claim
contradiction
unknown
```

### 6.7 Reports

```text
reports
  id
  report_type
  market_id
  event_id
  title
  thesis
  content_uri
  structured_payload_json
  input_artifact_ids
  output_artifact_ids
  created_by_agent
  version
  created_at
```

Recommended `report_type` enum:

```text
resolution_analysis
source_discovery
research_summary
comparative_base_rate
legal_analysis
sports_analysis
market_microstructure_analysis
entity_graph_update
feature_engineering_plan
modeling_report
recommendation_report
postmortem
unknown
```

---

## 7. Handling Schema Breadth and Context Limits

The schema will become too large to keep in agent context. The solution is a schema registry plus schema selection.

### 7.1 Schema registry

```text
schema_registry
  id
  schema_name
  domain
  table_names
  field_summary
  json_schema
  examples_json
  embedding
  version
```

### 7.2 Schema selection agent/tool

Before a task, the agent asks:

```text
Given this event, forecast target, and ETL task, which schema objects are relevant?
```

The tool returns only relevant tables, fields, enums, and examples.

This avoids loading the entire database schema into context.

### 7.3 Attribute JSON is allowed, but must become queryable

`attributes_json` is useful for generalization, but data engineering cannot depend on opaque unparsed blobs.

Therefore any JSON attribute used for modeling should be promoted into one of:

```text
FeatureSpec field
ExtractedFeature field
Materialized view
Generated feature frame column
Domain projection table
```

The rule:

```text
Attributes JSON is flexible memory.
Feature frames are queryable model input.
```

---

## 8. Dynamic Feature Extraction

This is the major missing capability.

During dataset and feature engineering, the model may discover it needs fields that do not exist yet.

Examples:

```text
settlement_pressure_score
judge_speed_score
procedural_stage
public_reputation_pressure
contractual_payment_ambiguity
team_injury_severity_score
regulatory_delay_risk
source_clarity_score
```

These fields may need to be extracted from:

```text
research reports
documents
web searches
database rows
knowledge graph neighborhoods
market comments
legal filings
sports reports
```

### 8.1 DynamicExtractionSchema

The agent should be allowed to create an extraction schema.

```text
dynamic_extraction_schemas
  id
  name
  purpose
  target_entity_types
  target_event_types
  input_artifact_types
  output_json_schema
  prompt_template
  validation_rules_json
  examples_json
  created_by_agent
  version
  approved
  created_at
```

Example:

```json
{
  "name": "legal_case_settlement_pressure_extractor",
  "purpose": "Extract features relevant to whether a legal case is likely to settle before the market deadline.",
  "output_json_schema": {
    "type": "object",
    "properties": {
      "settlement_pressure_score": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      },
      "reputation_pressure_score": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      },
      "procedural_stage": { "type": "string" },
      "payment_ambiguity": { "type": "string" },
      "supporting_quotes": { "type": "array", "items": { "type": "string" } },
      "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
    },
    "required": ["settlement_pressure_score", "procedural_stage", "confidence"]
  }
}
```

### 8.2 DynamicFeatureDefinition

Once extracted, fields become features.

```text
dynamic_feature_definitions
  id
  feature_name
  feature_type
  description
  forecast_targets
  source_schema_id
  extraction_schema_id
  computation_code_hash
  validation_rules_json
  version
  created_at
```

### 8.3 Extracted dynamic features

```text
extracted_dynamic_features
  id
  feature_definition_id
  entity_id
  event_id
  market_id
  document_id
  report_id
  value_json
  confidence
  evidence_item_ids
  extraction_run_id
  created_at
```

### 8.4 Function creation tool

The DataEngineerAgent should have a controlled tool:

```text
create_extraction_function(
  name,
  purpose,
  input_artifact_types,
  output_json_schema,
  validation_rules,
  examples
) -> DynamicExtractionSchema
```

Then:

```text
run_extraction_function(
  extraction_schema_id,
  input_artifact_ids,
  entity_scope,
  event_scope
) -> ExtractedDynamicFeatures
```

This allows the model to invent fields while still preserving structure, validation, and versioning.

---

## 9. Data Engineering Autonomy

### 9.1 DataEngineerAgent responsibilities

The DataEngineerAgent owns:

```text
inspect forecast target
inspect candidate model requirements
inspect available DB schema
select relevant schema subset
query available entities/events/evidence/reports
identify missing fields
create dynamic extraction schemas
request additional research if necessary
write ETL scripts
build feature frames
validate feature frames
profile feature quality
persist versioned artifacts
```

### 9.2 DataEngineerAgent output

```text
FeatureSpec
ETLTaskPlan
MissingDataRequests
DynamicExtractionSchemas
FeatureFrameVersion
FeatureFrameProfile
```

### 9.3 FeatureSpec

```text
feature_specs
  id
  market_id
  forecast_spec_id
  forecast_target
  candidate_model_family
  required_features_json
  optional_features_json
  fallback_features_json
  validation_rules_json
  created_by_agent
  version
  created_at
```

Example:

```json
{
  "forecast_target": "P_case_settles_before_deadline",
  "candidate_algorithms": [
    "survival_model",
    "bayesian_hierarchical_model",
    "market_prior_plus_evidence_update"
  ],
  "required_features": [
    {
      "name": "case_age_days",
      "source": "court_docket",
      "required": true
    },
    {
      "name": "settlement_conference_scheduled",
      "source": "docket_events",
      "required": true
    },
    {
      "name": "judge_historical_median_time_to_ruling",
      "source": "historical_cases",
      "required": false,
      "fallback": "court_median_time_to_ruling"
    }
  ],
  "validation_rules": [
    "no null market_id",
    "case_age_days >= 0",
    "feature timestamps <= run timestamp"
  ]
}
```

### 9.4 ETLTaskPlan

```text
etl_task_plans
  id
  feature_spec_id
  market_id
  tasks_json
  input_tables
  input_artifacts
  output_schema_json
  sandbox_requirements_json
  status
  created_at
```

### 9.5 MissingDataRequest

```text
missing_data_requests
  id
  market_id
  feature_spec_id
  probability_run_id
  requested_field
  requested_entity_type
  requested_event_type
  entity_ids
  event_ids
  reason
  priority
  acceptable_proxy_features_json
  status
  research_stage_id
  created_at
```

Example:

```json
{
  "requested_field": "judge_prior_settlement_rate",
  "requested_entity_type": "person",
  "reason": "Needed for legal settlement survival model",
  "acceptable_proxy_features": [
    "court_average_settlement_rate",
    "case_type_average_settlement_rate",
    "LLM-coded judge_speed_score"
  ]
}
```

---

## 10. Sandboxed Feature Engineering Runtime

The agent needs complete autonomy in a sandbox, not in production.

### 10.1 Workspace layout

```text
/workspaces/probability_runs/{run_id}/
  input/
    market_metadata.json
    resolution_analysis.json
    forecast_spec.json
    research_reports_manifest.json
    evidence_ledger.json
    kg_snapshot.json
    selected_schema.json
    feature_spec.json
    etl_task_plan.json

  code/
    build_features.py
    extract_dynamic_features.py
    validate_features.py
    model.py
    utils.py

  output/
    feature_frame.parquet
    feature_frame_sample.csv
    feature_profile.json
    model_output.json
    probability_components.json
    charts/
    run_report.md

  logs/
    stdout.log
    stderr.log
    tool_calls.jsonl
    errors.jsonl

  environment/
    requirements.txt
    lockfile.txt
    runtime_metadata.json
```

### 10.2 Sandbox permissions

Allow:

```text
read-only scoped database access
write access to workspace
write access to artifact storage
approved package installation
approved network calls through tools
script execution
unit tests and validation checks
```

Disallow:

```text
direct production mutations
unbounded internet scraping
untracked artifact writes
silent dependency drift
unscoped credentials
network access outside approved tools
```

### 10.3 Required provenance

Every feature frame and probability run should record:

```text
code hash
input artifact hashes
query hashes
selected schema version
KG snapshot version
research context version
dependency lockfile
runtime image version
created_at
agent version
model version
```

---

## 11. Feature Frames

Feature frames are the model-ready datasets.

```text
feature_frame_versions
  id
  market_id
  forecast_target
  feature_spec_id
  source_query_hash
  kg_snapshot_id
  research_context_version_id
  dataframe_uri
  schema_json
  row_count
  column_count
  missingness_profile_json
  generated_code_hash
  validation_status
  created_at
```

The feature frame is the boundary between data engineering and modeling.

```text
Research reports + DB + KG + dynamic extraction
  -> FeatureFrameVersion
  -> ProbabilityRun
```

---

## 12. Probability Modeling

### 12.1 ModelingAgent responsibilities

The ModelingAgent owns:

```text
inspect ForecastSpec
inspect FeatureFrameVersion
select model strategy
write modeling code
run code in sandbox
evaluate and calibrate when possible
produce probability components
produce final probability
save artifacts
explain result
```

### 12.2 Model tiers

```text
Tier 0: no-data fallback
  market prior + structured LLM evidence update

Tier 1: sparse-data Bayesian model
  priors + evidence deltas + explicit uncertainty

Tier 2: comparable-events model
  historical analogs + similarity weighting

Tier 3: supervised ML
  trained on resolved historical examples

Tier 4: ensemble
  market prior + ML + Bayesian + LLM evidence + calibration
```

### 12.3 Candidate algorithms

Legal/event markets:

```text
Bayesian hierarchical models
Gradient boosting / XGBoost / LightGBM
Survival analysis / hazard models
Bayesian evidence updating
Retrieval-augmented evidence scoring
Knowledge graph similarity models
Market microstructure models
Calibration models
```

Sports markets:

```text
Elo
Glicko
Bradley-Terry
Poisson goal models
Bayesian team-strength models
player-impact models
injury-adjusted simulations
Monte Carlo simulations
market-implied priors
```

General event markets:

```text
base-rate models
similarity-weighted historical analogs
time-to-event models
Bayesian networks
logistic regression
gradient boosting
LLM-coded feature update models
ensemble calibration
```

### 12.4 ProbabilityRun

```text
probability_runs
  id
  market_id
  forecast_spec_id
  model_family
  run_status
  run_version
  parent_run_id
  input_dataset_version_id
  feature_frame_version_id
  model_code_version_id
  research_context_version_id
  kg_snapshot_id
  market_snapshot_id
  prior_probability
  posterior_probability
  resolution_adjusted_probability
  confidence_interval_low
  confidence_interval_high
  calibration_method
  brier_backtest_score
  log_loss_backtest_score
  created_by_agent
  started_at
  completed_at
  failure_reason
```

### 12.5 ProbabilityRunComponents

```text
probability_run_components
  id
  probability_run_id
  component_name
  component_type
  input_probability
  output_probability
  weight
  uncertainty
  explanation
  artifact_id
```

Recommended `component_type` enum:

```text
market_prior
base_rate
ml_model
bayesian_update
llm_evidence_delta
survival_adjustment
resolution_adjustment
calibration_adjustment
liquidity_adjustment
portfolio_risk_adjustment
manual_override
```

Example:

```text
Market prior: 0.42
Legal base-rate model: 0.36
Survival timing adjustment: -0.08
LLM evidence update: +0.06
Resolution ambiguity adjustment: -0.04
Calibration adjustment: -0.02
Final P(resolve YES): 0.40
```

---

## 13. Versioned Artifacts

Everything important should be versioned.

```text
ForecastSpecVersion
ResearchContextVersion
EvidenceLedgerVersion
KGSnapshotVersion
FeatureSpecVersion
FeatureFrameVersion
ModelCodeVersion
ProbabilityRunVersion
RecommendationVersion
```

### 13.1 Artifact table

```text
artifacts
  id
  artifact_type
  market_id
  event_id
  workflow_id
  stage_id
  uri
  content_hash
  structured_payload_json
  metadata_json
  created_by_agent
  version
  created_at
```

Recommended artifact types:

```text
raw_market_payload
resolution_analysis
forecast_spec
research_plan
source_map
evidence_ledger
graph_patch_proposal
kg_snapshot
feature_spec
etl_task_plan
dynamic_extraction_schema
feature_frame
feature_profile
model_code
model_output
probability_components
recommendation_report
approval_record
postmortem
```

---

## 14. Database Choice

Recommended starting point:

```text
Postgres + JSONB + pgvector + graph-shaped edge tables
```

Why:

```text
relational integrity for workflows and runs
JSONB flexibility for domain-specific attributes
pgvector for semantic retrieval
edge tables for graph-like reuse
SQL for data engineering
simple operational path on AWS RDS
```

Avoid starting with a pure graph database or pure document store. Add specialized systems only when needed:

```text
Neo4j later if graph traversal becomes a bottleneck
ClickHouse later for high-volume time series/orderbook data
S3/object storage for documents and artifacts
DuckDB/Polars inside sandbox for local feature engineering
```

---

## 15. Core Database Modules

### 15.1 `markets`

```text
polymarket_events
polymarket_markets
market_snapshots
orderbook_snapshots
resolution_rules
```

### 15.2 `world`

```text
entities
events
entity_edges
entity_event_roles
documents
evidence_items
claims
```

### 15.3 `research`

```text
research_stages
research_plans
source_maps
reports
evidence_ledger_versions
```

### 15.4 `kg`

```text
graph_patch_proposals
graph_patch_items
kg_snapshots
entity_merge_proposals
```

### 15.5 `features`

```text
schema_registry
feature_specs
etl_task_plans
dynamic_extraction_schemas
dynamic_feature_definitions
extracted_dynamic_features
feature_frame_versions
missing_data_requests
```

### 15.6 `modeling`

```text
model_registry
model_code_versions
probability_runs
probability_run_components
probability_run_artifacts
calibration_profiles
backtest_results
```

### 15.7 `decision`

```text
recommendations
approval_decisions
position_journal
trade_intents
portfolio_snapshots
outcome_records
postmortems
```

---

## 16. Agent Set

### 16.1 Implemented/straightforward agents

```text
ResolutionRuleAgent
  output: ResolutionRuleAnalysis

ResearchPlannerAgent
  output: ResearchPlan

SourceDiscoveryAgent
  output: SourceMap

EvidenceExtractionAgent
  output: EvidenceItems

KnowledgeGraphAgent
  output: GraphPatchProposal
```

### 16.2 Hard agents

```text
DataEngineerAgent
  output:
    FeatureSpec
    ETLTaskPlan
    MissingDataRequests
    DynamicExtractionSchemas
    FeatureFrameVersion

ModelingAgent
  output:
    ProbabilityRun
    ProbabilityRunComponents
    ModelArtifacts
    ModelingReport
```

### 16.3 Supporting tools

```text
query_database
select_relevant_schema
query_knowledge_graph
propose_graph_patch
run_research
create_extraction_function
run_extraction_function
write_file
apply_patch
run_script
install_package
validate_feature_frame
persist_artifact
create_probability_run
```

---

## 17. DataEngineerAgent Control Loop

```text
1. Load ForecastSpec
2. Load ResolutionRuleAnalysis
3. Select relevant schema subset
4. Query database/KG/evidence/reports
5. Identify candidate models and required features
6. Determine available features
7. Determine missing fields
8. If missing fields are extractable:
     create DynamicExtractionSchema
     run extraction against reports/documents
9. If missing fields require new research:
     create MissingDataRequest
     call ResearchRunner
     ingest new reports/evidence/KG patches
10. Write ETL code
11. Run ETL code in sandbox
12. Validate output
13. Profile missingness and leakage
14. Persist FeatureFrameVersion
```

---

## 18. ModelingAgent Control Loop

```text
1. Load ForecastSpec
2. Load FeatureFrameVersion
3. Load MarketSnapshot
4. Load CalibrationProfile if available
5. Choose model tier
6. Write modeling code
7. Run code in sandbox
8. Generate probability components
9. Compute posterior and resolution-adjusted probability
10. Compute uncertainty interval
11. Run backtest/calibration if enough historical data exists
12. Persist ProbabilityRun
13. Generate ModelingReport
```

---

## 19. Example: Legal Event Market

Market:

```text
Elon Musk will win his case against Sam Altman.
```

Resolution rule:

```text
YES if the court filing or resolution determines Sam Altman owes any money to Elon Musk or has to settle out of court with Elon. Otherwise NO.
```

### 19.1 Forecast targets

```text
P_court_orders_sam_to_pay_elon
P_sam_personally_settles_with_elon
P_openai_or_affiliated_party_settles
P_settlement_wording_satisfies_rule
P_case_unresolved_by_market_deadline
P_market_resolves_yes
```

### 19.2 Required evidence

```text
court docket
complaint
motions
orders
settlement notices
judge history
similar case outcomes
party incentives
official resolution source
Polymarket/UMA precedent
```

### 19.3 Candidate features

```text
case_age_days
procedural_stage
motion_to_dismiss_status
settlement_conference_scheduled
judge_speed_score
judge_plaintiff_favorability_score
claim_strength_score
settlement_pressure_score
public_reputation_pressure_score
payment_source_ambiguity
personal_liability_ambiguity
market_deadline_pressure
resolution_source_clarity_score
```

### 19.4 Candidate model stack

```text
market-implied prior
legal base-rate model
survival model for timing
Bayesian evidence updater
LLM-derived feature extraction
resolution ambiguity adjustment
calibration layer
```

---

## 20. Recommendation Logic

Recommendation is downstream of probability, not identical to probability.

```text
edge = P_market_resolves_yes - market_implied_probability
```

But the recommendation must also consider:

```text
liquidity
spread
fees
slippage
position sizing
portfolio correlation
rule risk
source confidence
model uncertainty
time to resolution
opportunity cost
```

Recommendation output:

```text
recommendations
  id
  market_id
  probability_run_id
  market_snapshot_id
  suggested_action
  suggested_side
  suggested_size
  max_price
  edge
  confidence
  risk_notes
  thesis_summary
  approval_status
  created_at
```

Recommended `suggested_action` enum:

```text
buy_yes
buy_no
sell_yes
sell_no
hold
avoid
watch
research_more
```

---

## 21. Human Approval and Journal

Every recommendation should flow through approval.

```text
approval_decisions
  id
  recommendation_id
  approved
  rejection_reason
  modified_action_json
  decided_at
```

Position journal:

```text
position_journal
  id
  market_id
  recommendation_id
  approval_decision_id
  action_taken
  size
  price
  thesis_report_id
  probability_run_id
  notes
  created_at
```

This allows postmortem analysis:

```text
Was the probability wrong?
Was the rule interpretation wrong?
Was sizing wrong?
Was the market illiquid?
Was the human rejection correct?
```

---

## 22. Local Implementation Plan

### 22.1 Milestone 1: Static Event Compiler skeleton

Implement:

```text
MarketMetadata schema
ResolutionRuleAnalysis schema
ForecastSpec schema
ResearchPlan schema
EvidenceItem schema
GraphPatchProposal schema
FeatureSpec schema
ETLTaskPlan schema
ProbabilityRun schema
Recommendation schema
```

Run a single fake/test event through the pipeline.

### 22.2 Milestone 2: Cursor sandbox workspace runner

Implement:

```text
create_run_workspace(run_id)
write_input_artifacts(run_id)
run_agent_step(step_name)
write_output_artifacts(run_id)
log_tool_calls(run_id)
```

### 22.3 Milestone 3: DataEngineerAgent prototype

Implement:

```text
schema selection
feature spec generation
ETL plan generation
script writing
script execution
feature frame validation
feature frame persistence
```

Use local Postgres or SQLite initially; use DuckDB/Polars/Pandas inside the sandbox.

### 22.4 Milestone 4: Dynamic extraction schemas

Implement:

```text
create_extraction_schema
run_extraction_schema
save_extracted_dynamic_features
promote_extracted_features_to_feature_frame
```

### 22.5 Milestone 5: ProbabilityRun prototype

Implement model tiers:

```text
Tier 0: market prior + manual/LLM evidence deltas
Tier 1: Bayesian update with uncertainty
Tier 2: comparable-events similarity model
```

### 22.6 Milestone 6: End-to-end recommendation

Implement:

```text
market price input
edge calculation
risk adjustment
recommendation report
approval/rejection capture
position journal
```

### 22.7 Milestone 7: Temporal/OpenAI Agents SDK migration

Map local steps to:

```text
Temporal workflows
Temporal activities
Agents SDK tools
Agents SDK handoffs
sandbox runtime
artifact store
trace observability
```

---

## 23. Production Deployment Sketch on AWS

```text
RDS Postgres:
  system of record, JSONB, pgvector

S3:
  raw documents, reports, feature frames, model outputs, logs

ECS/EKS/Batch:
  Temporal workers and sandbox workers

Temporal Cloud or self-hosted Temporal:
  durable orchestration

Secrets Manager:
  API keys and database credentials

CloudWatch/OpenTelemetry:
  logs, metrics, traces

VPC controls:
  restrict sandbox network access
```

---

## 24. Critical Open Questions

1. What is the minimum generic event schema that supports legal, sports, politics, business, crypto, macro, and cultural markets?
2. Which attributes should remain JSONB versus promoted into typed fields?
3. What is the governance model for dynamic extraction schemas?
4. Which graph patches require human approval?
5. How much sandbox autonomy is allowed in production?
6. Which package installs are allowed?
7. What is the minimum viable calibration framework?
8. How should model uncertainty affect position sizing?
9. How should rule ambiguity be priced?
10. How should reports and feature frames be compared across run versions?

---

## 25. Final System Mental Model

```text
Temporal is the durable operating system.
OpenAI Agents SDK provides specialist agents, tools, handoffs, tracing, and sandbox harnesses.
Postgres is the system of record.
S3 is the artifact memory.
The knowledge graph is reusable world state.
The Forecast Specification is the bridge between research and modeling.
The Feature Frame is the bridge between data engineering and probability.
The Probability Run is the auditable forecast.
The Recommendation is the decision artifact.
The Approval Record is the human control point.
```

The system should feel like an autonomous research analyst, data engineer, data scientist, and trading analyst operating inside a controlled, versioned, inspectable runtime.

The central implementation target is:

```text
Event Choice
  -> Compile Event
  -> Analyze Resolution
  -> Plan Research
  -> Extract Evidence
  -> Update Knowledge Graph
  -> Engineer Features
  -> Run Probability Model
  -> Recommend Action
  -> Human Approves or Rejects
  -> Learn from Outcome
```
