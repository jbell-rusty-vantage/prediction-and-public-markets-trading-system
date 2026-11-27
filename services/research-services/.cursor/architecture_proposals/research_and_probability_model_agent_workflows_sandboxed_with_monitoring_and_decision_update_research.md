# Polymarket Event Compiler: Architecture and Implementation Document

```
Core Architectural Separation

The system contains four distinct state layers:

1. World State
   entities
   events
   documents
   relationships

2. Research State
   reports
   evidence
   research runs
   source maps

3. Feature Engineering State
   extraction schemas
   temporary features
   feature frames
   ETL outputs

4. Modeling and Decision State
   probability runs
   recommendations
   approvals
   monitoring runs

```

## 0. Database Development Strategy (Supabase)

```
6. Supabase + Declarative Schema + Migrations


Database Development Strategy

The system will use:

Supabase Postgres

as the primary operational database.

Schema management should be:

declarative
version-controlled
migration-driven

Recommended workflow:

schema definition files
  -> schema diff
  -> generated migration
  -> reviewed migration
  -> applied migration

The database schema should remain:

human-readable
reviewable
reproducible
environment-consistent

Recommended stack:

Supabase
Postgres
pgvector
SQL migration files
declarative schema definitions

Avoid:

runtime schema mutation
implicit ORM-generated production drift
untracked schema evolution

```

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

```
Sandboxed Research Runtime and Artifact Persistence

Even in the local Cursor sandbox implementation, all durable research artifacts and generated reports should be persisted to S3-compatible object storage rather than remaining only in local workspace state.

The Cursor sandbox should be treated as:

ephemeral execution compute

while S3 is treated as:

durable artifact memory

This keeps the local implementation aligned with the production architecture and avoids coupling artifact lifecycle to sandbox lifecycle.

Research artifact persistence model

Research runs generate:

research reports
intermediate extraction outputs
feature engineering outputs
structured evidence ledgers
KG patch proposals
model artifacts
run logs
generated code
feature frames

These should be stored in:

s3://bucket/research_runs/{run_id}/...
s3://bucket/probability_runs/{run_id}/...
s3://bucket/artifacts/{artifact_type}/{artifact_id}/...

The database stores metadata and references only:

artifact_uri
content_hash
version
mime_type
storage_backend
created_at
Cursor sandbox alignment

Even in local development:

local workspace
-> generates artifacts
-> uploads artifacts to S3
-> persists metadata to Postgres

This guarantees parity between:

local Cursor runtime
production Temporal runtime

and allows:

resume/replay
cross-run retrieval
artifact lineage
shared reports across workflows
long-term storage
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

```
5.4.1 Research Execution Modes

Research workflows support three distinct orchestration modes.

Mode 1: Full Iterative Research

The workflow loops until:

research objectives are satisfied
confidence threshold is reached
budget exhausted
max_cycles reached
human interruption

Structure:

research
 -> evaluate gaps
 -> gather evidence
 -> synthesize
 -> identify missing information
 -> repeat

This mode is appropriate for:

open-ended investigations
complex legal analysis
poorly understood markets
early-stage event discovery

Configuration:

max_cycles
confidence_threshold
max_budget
max_runtime
stop_conditions
Mode 2: Full Stage-Based Research

Research is decomposed into ordered dependent stages.

Each stage receives:

outputs from upstream stages
research context
budget constraints
tool permissions

Structure:

Stage A -> Stage B -> Stage C

Dependencies are explicit.

Example:

Resolution Analysis
  -> Source Discovery
  -> Evidence Collection
  -> Comparative Research
  -> Feature Engineering
  -> Modeling

Outputs from dependency stages become inputs to downstream stages.

This mode is appropriate for:

predictable workflows
auditable pipelines
strict governance
production orchestration
Mode 3: Hybrid Stage-Based Iterative Research

A stage-based workflow where individual stages may themselves run iterative loops.

Structure:

Stage A
  -> Stage B (iterative)
  -> Stage C
  -> Stage D (iterative)

Example:

Stage 1: Resolution analysis
Stage 2: Source discovery (iterative until source coverage threshold met)
Stage 3: Evidence extraction
Stage 4: Data engineering (iterative feature extraction loop)
Stage 5: Modeling

Each iterative stage may terminate via:

confidence threshold
coverage threshold
max_cycles
budget exhaustion
human approval
Research Budget Model

All research execution modes are budget constrained.

Budgets apply at:

workflow level
stage level
iteration level
tool level
model-call level

Each workflow should track:

tokens consumed
API cost
sandbox compute
wall-clock runtime
queries executed
documents processed

Suggested schema:

research_runs
  id
  execution_mode
  max_cycles
  current_cycle
  budget_policy_id
  parent_run_id
  status
  started_at
  completed_at

Recommended enum:

full_iterative
full_stage_based
hybrid_stage_iterative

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

```
3. Documents, Extracted Text Versions, and Chunks

This is one of the most important modeling clarifications.

Your instinct is correct: you should separate:

Document
Document Version
Extracted Representation
Chunk

rather than trying to flatten everything.

I would replace the current document section with the following structure.

Revised Document Architecture
documents

Represents the canonical source object.

documents
  id
  document_type
  canonical_uri
  source_entity_id
  external_id
  title
  published_at
  retrieved_at
  content_hash
  metadata_json
  created_at

The documents table represents:

the logical document identity

NOT a specific extracted representation.

Examples:

court filing
news article
PDF
tweet/thread
research report
webpage
document_versions

Represents a concrete retrieved or normalized version.

document_versions
  id
  document_id
  version_type
  parent_version_id
  storage_uri
  mime_type
  extraction_method
  language
  extracted_text
  extraction_metadata_json
  created_at

Recommended version_type enum:

raw
normalized
ocr
markdown
cleaned_text
structured_extract
llm_transformed
annotated

This solves the major ambiguity between:

original PDF
OCR text
normalized markdown
cleaned extraction
LLM structured extraction

All are versions of the same logical document.

document_chunks

Chunks belong to a specific document version.

document_chunks
  id
  document_version_id
  chunk_index
  prev_chunk_id
  next_chunk_id
  chunk_text
  token_count
  embedding
  metadata_json
  created_at

Your instinct about ordering and prev/next relationships is correct.

You want BOTH:

chunk_index
prev_chunk_id
next_chunk_id

because:

chunk_index supports:
fast ordering
window retrieval
range queries
prev/next supports:
graph traversal
semantic expansion
streaming reconstruction
agent navigation

This is especially useful for:

legal documents
transcripts
long reports
multi-page evidence chains
Why chunks should attach to versions not documents

Critical distinction:

same document
different extracted forms
different chunk boundaries
different embeddings
different normalization

Chunking the canonical document directly becomes brittle.


```

Document-Level Relationship Strategy

Initially, extracted entities and relationships should attach to:

documents

rather than individual chunks.

Reasoning:

simpler implementation
lower graph complexity
easier provenance management
lower ingestion overhead
better retrieval ergonomics

Chunk-level provenance can be added later for high-precision citation systems.

The initial tradeoff favors:

operational simplicity over maximal granularity
Minimal Powerful Relationship Set

I would strongly reduce the edge vocabulary initially.

Too many predicates destroys graph consistency.

Recommended initial set:

ABOUT
MENTIONS
SUPPORTS
CONTRADICTS
WRITTEN_BY
PUBLISHED_BY
PART_OF
RELATED_TO
CAUSES
AFFECTS
SAME_AS

This is enough to support:

retrieval
evidence linkage
causal reasoning
document provenance
feature engineering
cross-event analysis
entity resolution

You can later specialize.

Relationship Semantics
ABOUT

Primary subject matter.

Document ABOUT legal case
Report ABOUT market
MENTIONS

Weak reference.

Document MENTIONS Elon Musk
SUPPORTS

Evidence relationship.

Evidence SUPPORTS claim
Document SUPPORTS hypothesis
CONTRADICTS

Conflict relationship.

Claim CONTRADICTS other claim
WRITTEN_BY

Authorship.

PUBLISHED_BY

Publishing source.

PART_OF

Hierarchical composition.

filing PART_OF case
game PART_OF season
RELATED_TO

Fallback generic relation.

CAUSES

Causal or directional influence.

AFFECTS

Weaker directional dependency.

SAME_AS

Identity resolution.

```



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

```
Dynamic Feature Engineering is More Important Than Entity Extraction

The primary purpose of the system is not merely extracting entities or building a static knowledge graph.

The central objective is:

constructing dynamic probabilistic feature representations

for forecasting and decision making.

Many important fields:

do not exist in source systems
cannot be statically predefined
must be derived dynamically
may only exist transiently during a modeling run

Examples:

settlement_pressure_score
market_manipulation_risk
narrative_consensus_shift
injury_uncertainty_factor
resolution_ambiguity_score
regulatory_delay_probability

Some features:

should never be persisted

because they are:

temporary
highly derived
run-specific
experimental
model-family dependent

The system therefore distinguishes:

persistent world-state data
vs
ephemeral feature-engineering state

The dynamic feature engineering system is more important than static extracted entities because:

forecasting depends on representations optimized for prediction,
not merely storage of observed facts.

```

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

## 24. Decision Control Flow and Live Position Monitoring

The previous sections define the Event Compiler up to the point where a probability model has produced a recommendation. The next required feature is the **Decision Control and Monitoring Layer**.

This layer converts a one-time research/modeling result into a durable human-in-the-loop decision workflow with scheduled updates, event-driven updates, budget limits, and repeated re-approval cycles.

The key idea:

```text
A recommendation is not the end of the workflow.
It is the beginning of a monitored decision lifecycle.
```

---

## 25. Recommendation Decision States

Once a `Recommendation` is produced, the system must route it through a human approval workflow.

### 25.1 Possible human decisions

```text
approve_as_is
approve_with_order_edits
approve_hold_no_trade
reject_end_workflow
reject_need_more_research
reject_probability_model
reject_resolution_analysis
reject_data_quality
reject_risk_or_sizing
request_manual_review
```

### 25.2 Meaning of each decision

```text
approve_as_is
  Accept the recommendation and proposed order exactly as generated.

approve_with_order_edits
  Accept the recommendation thesis but modify order parameters such as size, limit price, side, max slippage, or execution timing.

approve_hold_no_trade
  Accept the analytical result but choose to hold current position or watch without placing a new trade.

reject_end_workflow
  Reject the recommendation and terminate monitoring for this event/market.

reject_need_more_research
  Reject because the research is insufficient. This should compile a new research mission.

reject_probability_model
  Reject because the probability model, features, assumptions, calibration, or uncertainty handling are insufficient. This returns the workflow to modeling and/or data engineering stages.

reject_resolution_analysis
  Reject because the resolution-rule interpretation is suspect. This returns the workflow to resolution analysis and forecast specification.

reject_data_quality
  Reject because data coverage, provenance, extracted features, or feature frame quality is inadequate. This returns to data engineering and possibly research.

reject_risk_or_sizing
  Reject the trade construction even if the probability estimate is acceptable. This returns to recommendation/risk sizing.

request_manual_review
  Pause the workflow and request a deeper manual inspection.
```

---

## 26. Decision Routing Logic

### 26.1 Control flow

```text
Recommendation produced
  -> HumanApprovalWorkflow
      -> approve_as_is
          -> CreateTradeIntent
          -> ExecuteTrade or QueueTrade
          -> StartMonitoringWorkflow

      -> approve_with_order_edits
          -> CreateEditedTradeIntent
          -> ExecuteTrade or QueueTrade
          -> StartMonitoringWorkflow

      -> approve_hold_no_trade
          -> SaveHoldDecision
          -> StartMonitoringWorkflow if market remains relevant

      -> reject_end_workflow
          -> SaveRejectionReason
          -> EndWorkflow

      -> reject_need_more_research
          -> CompileNewResearchMission
          -> RunResearch
          -> UpdateEvidence/KG
          -> Re-runFeatureEngineering if needed
          -> Re-runProbabilityModeling
          -> NewRecommendation
          -> HumanApprovalWorkflow

      -> reject_probability_model
          -> ReturnToModelingWorkflow
          -> possibly ReturnToDataEngineeringWorkflow
          -> NewProbabilityRun
          -> NewRecommendation
          -> HumanApprovalWorkflow

      -> reject_resolution_analysis
          -> ReturnToResolutionAnalysisWorkflow
          -> UpdateForecastSpec
          -> Re-run downstream stages
          -> NewRecommendation
          -> HumanApprovalWorkflow

      -> reject_data_quality
          -> CreateMissingDataRequests
          -> ReturnToResearch/DataEngineering
          -> NewFeatureFrame
          -> NewProbabilityRun
          -> NewRecommendation
          -> HumanApprovalWorkflow

      -> reject_risk_or_sizing
          -> ReturnToRecommendationWorkflow
          -> NewOrderProposal
          -> HumanApprovalWorkflow
```

### 26.2 Decision routing table

```text
approval_decision_type       next_workflow
------------------------------------------------------
approve_as_is                trade_execution + monitoring
approve_with_order_edits      trade_execution + monitoring
approve_hold_no_trade         monitoring or end
reject_end_workflow           end
reject_need_more_research     research_planning
reject_probability_model      modeling or data_engineering
reject_resolution_analysis    resolution_analysis
reject_data_quality           data_engineering or research
reject_risk_or_sizing         recommendation
request_manual_review         paused/manual
```

---

## 27. Trade Intent and Execution Abstraction

The system should distinguish recommendation from execution.

```text
Recommendation
  -> ApprovalDecision
  -> TradeIntent
  -> TradeExecutionAttempt
  -> PositionSnapshot
```

### 27.1 TradeIntent

```text
trade_intents
  id
  market_id
  recommendation_id
  approval_decision_id
  side
  action
  size
  limit_price
  max_slippage
  time_in_force
  execution_strategy
  status
  created_at
  expires_at
  metadata_json
```

Recommended `action` enum:

```text
buy_yes
buy_no
sell_yes
sell_no
hold
reduce
close
watch
```

Recommended `execution_strategy` enum:

```text
immediate_limit
post_only_limit
twap
manual
paper_trade
simulation_only
```

### 27.2 TradeExecutionAttempt

```text
trade_execution_attempts
  id
  trade_intent_id
  status
  submitted_order_json
  exchange_response_json
  filled_size
  average_fill_price
  fees
  error_message
  created_at
  completed_at
```

### 27.3 PositionSnapshot

```text
position_snapshots
  id
  market_id
  timestamp
  side
  size
  average_entry_price
  mark_price
  unrealized_pnl
  realized_pnl
  exposure
  metadata_json
```

---

## 28. Time Frame of Interest

If a recommendation is approved, a trade is made, a position is held, or the market remains actively watched, the system enters a monitoring window.

```text
monitoring_window = current_time -> projected_resolution_date
```

The projected resolution date may be uncertain or moving.

Possible sources:

```text
Polymarket market close time
explicit resolution rule deadline
court calendar date
sports game start/end time
election date
filing deadline
earnings release date
manual analyst estimate
model-estimated resolution date
```

### 28.1 ProjectedResolutionDate

```text
projected_resolution_dates
  id
  market_id
  source_type
  projected_resolution_time
  confidence
  evidence_item_ids
  created_by_agent
  created_at
```

Recommended `source_type` enum:

```text
market_close_time
resolution_rule
official_schedule
court_calendar
sports_schedule
election_calendar
company_calendar
model_estimate
manual_override
unknown
```

---

## 29. Monitoring Plan

After approval, the system should compile a monitoring plan.

The monitoring plan defines:

```text
what to monitor
how often to monitor
which sources to check
which triggers matter
how much budget can be spent
when to rerun research
when to rerun modeling
when to notify the human
when to stop
```

### 29.1 MonitoringPlan

```text
monitoring_plans
  id
  market_id
  position_id
  recommendation_id
  start_time
  projected_resolution_time
  status
  monitoring_strategy
  max_total_budget_usd
  max_total_tokens
  max_run_budget_usd
  max_run_tokens
  default_check_interval_minutes
  event_trigger_config_json
  scheduled_run_config_json
  stop_conditions_json
  created_at
  updated_at
```

Recommended `monitoring_strategy` enum:

```text
scheduled_only
event_driven_only
hybrid
manual_only
```

---

## 30. Scheduled Research and Modeling Runs

The system should support cron-like scheduled monitoring.

### 30.1 Scheduled run types

```text
light_check
  Cheap source check. Detects whether anything material changed.

research_refresh
  Runs targeted research based on the monitoring plan.

full_research_rerun
  Re-runs research stages more broadly.

feature_refresh
  Rebuilds feature frame using latest evidence and market data.

probability_refresh
  Re-runs probability modeling.

recommendation_refresh
  Produces a new recommendation and routes to approval.
```

### 30.2 Monitoring schedule examples

Legal market:

```text
Daily light docket check
Weekly research refresh
Immediate rerun if new court order, settlement notice, or motion decision appears
Full probability rerun after any material docket event
```

Sports market:

```text
Daily injury/news check
Hourly check on game day
Immediate rerun after lineup/injury update
Final model rerun 30-60 minutes before game start
```

Crypto/macro market:

```text
Hourly market data check
Daily research refresh
Immediate rerun on threshold price movement or official announcement
```

### 30.3 MonitoringRun

```text
monitoring_runs
  id
  monitoring_plan_id
  market_id
  run_type
  trigger_type
  trigger_payload_json
  status
  budget_spent_usd
  tokens_spent
  started_at
  completed_at
  output_artifact_ids
  resulted_in_new_recommendation
```

Recommended `trigger_type` enum:

```text
cron
manual
event_detected
price_threshold
volume_threshold
new_document
new_market_comment
position_risk_threshold
resolution_deadline_approaching
```

---

## 31. Event-Driven Triggers

Scheduled runs are not enough. The system should also support event-driven triggers.

Examples:

```text
new court filing
new court order
settlement notice
market price moves more than threshold
liquidity changes materially
large wallet trade
new official source update
sports injury report
lineup change
weather change
regulatory announcement
company press release
market enters final resolution window
```

### 31.1 Trigger configuration

```text
event_trigger_configs
  id
  monitoring_plan_id
  trigger_name
  trigger_type
  source_type
  query_or_filter_json
  threshold_json
  min_confidence
  cooldown_minutes
  enabled
  created_at
```

### 31.2 Trigger result

```text
event_trigger_results
  id
  trigger_config_id
  monitoring_plan_id
  detected_at
  payload_json
  confidence
  dedupe_key
  action_taken
  monitoring_run_id
```

Recommended `action_taken` enum:

```text
ignored_duplicate
logged_only
light_check_started
research_refresh_started
probability_refresh_started
approval_requested
manual_review_requested
```

---

## 32. Budget Governance

Monitoring must be budget-aware.

Budgets apply to:

```text
token spending
model calls
web/search calls
paid APIs
sandbox compute time
human attention
trading capital at risk
```

### 32.1 BudgetPolicy

```text
budget_policies
  id
  market_id
  monitoring_plan_id
  max_total_budget_usd
  max_total_tokens
  max_daily_budget_usd
  max_daily_tokens
  max_single_run_budget_usd
  max_single_run_tokens
  escalation_threshold_usd
  require_approval_above_usd
  created_at
```

### 32.2 Budget-aware behavior

```text
If budget remaining is high:
  allow broader research and full model reruns

If budget remaining is medium:
  run targeted research and feature refresh only

If budget remaining is low:
  run light checks and market-data-only updates

If budget exhausted:
  pause automated runs and request approval
```

### 32.3 Research mission budget

Each research mission should specify:

```text
max_sources
max_queries
max_tokens
max_runtime_seconds
required_artifacts
stop_when_confidence_reached
stop_when_no_material_change
```

---

## 33. New Research Mission Compilation

When a recommendation is rejected for “too little research” or monitoring detects a material gap, the system should compile a new research mission.

### 33.1 ResearchMission

```text
research_missions
  id
  parent_workflow_id
  market_id
  reason
  mission_type
  questions_json
  required_sources_json
  budget_json
  dependencies_json
  status
  created_at
```

Recommended `mission_type` enum:

```text
fill_missing_data
investigate_new_event
resolve_contradiction
improve_base_rate
verify_resolution_rule
monitor_material_change
manual_research_request
```

### 33.2 Research mission examples

```text
Reason: too little research
Mission:
  Find official docket entries, latest filings, and credible reporting on settlement posture.

Reason: probability model rejected
Mission:
  Gather historical comparable cases and judge timing data.

Reason: resolution analysis rejected
Mission:
  Find prior Polymarket/UMA resolution precedents for similar wording.

Reason: new event detected
Mission:
  Analyze whether the new filing materially changes P_market_resolves_yes.
```

---

## 34. Re-Decision Loop

Every material refresh should produce a new recommendation and route through the same approval workflow.

```text
MonitoringRun completed
  -> if no material change:
       save run summary
       continue monitoring

  -> if material change but probability unchanged:
       save explanation
       optionally notify
       continue monitoring

  -> if probability changed beyond threshold:
       generate RecommendationRefresh
       request human approval

  -> if position risk changed beyond threshold:
       generate RiskRecommendation
       request human approval

  -> if resolution risk changed:
       generate ResolutionRiskRecommendation
       request human approval
```

### 34.1 Materiality thresholds

```text
probability_change_threshold
edge_change_threshold
market_price_change_threshold
expected_value_change_threshold
position_exposure_threshold
rule_risk_change_threshold
confidence_drop_threshold
new_evidence_severity_threshold
```

### 34.2 Recommendation refresh types

```text
increase_position
reduce_position
close_position
reverse_position
hold
watch
research_more
avoid_new_entry
```

---

## 35. Monitoring Reports

Every monitoring run should produce a compact report.

```text
monitoring_run_reports
  id
  monitoring_run_id
  market_id
  summary
  material_changes_json
  new_evidence_item_ids
  probability_run_id
  recommendation_id
  budget_spent_json
  created_at
```

Report should answer:

```text
What changed?
What did not change?
Did the probability move?
Did the recommendation move?
Did the position risk move?
Was budget consumed?
Is human action required?
```

---

## 36. Cursor Sandbox Implementation

The local Cursor version should simulate the production monitoring system without requiring Temporal initially.

### 36.1 Local modules

```text
/app/decision_control/
  approval_router.py
  decision_types.py
  trade_intents.py
  monitoring_plan.py
  monitoring_runner.py
  trigger_evaluator.py
  budget_policy.py

/app/workflows/
  run_recommendation_approval.py
  run_monitoring_cycle.py
  run_research_refresh.py
  run_probability_refresh.py

/app/schedules/
  scheduler.py
  cron_registry.py

/workspaces/monitoring_runs/{monitoring_run_id}/
  input/
  code/
  output/
  logs/
```

### 36.2 Local control loop

```text
python scripts/run_event_compiler.py --market-id X
python scripts/review_recommendation.py --recommendation-id Y --decision approve_as_is
python scripts/create_monitoring_plan.py --market-id X --position-id Z
python scripts/run_monitoring_cycle.py --monitoring-plan-id P --run-type light_check
```

### 36.3 Local scheduler options

For Cursor/local development:

```text
APScheduler
cron
Celery beat
simple polling loop
manual CLI command
```

A minimal local loop:

```text
while true:
  find due monitoring plans
  create monitoring run
  execute run
  persist artifacts
  route to approval if needed
  sleep
```

---

## 37. Production Implementation with Temporal, Agents SDK, and FastAPI

### 37.1 FastAPI trigger layer

FastAPI can serve as the external command surface.

Endpoints:

```text
POST /events/{market_id}/compile
POST /recommendations/{recommendation_id}/decision
POST /monitoring-plans
POST /monitoring-plans/{id}/pause
POST /monitoring-plans/{id}/resume
POST /monitoring-runs/{id}/trigger
GET  /markets/{market_id}/state
GET  /recommendations/{id}
GET  /monitoring-plans/{id}
```

FastAPI should not perform heavy work directly. It should start Temporal workflows or signal existing workflows.

### 37.2 Temporal workflows

```text
EventCompilerWorkflow
HumanApprovalWorkflow
TradeExecutionWorkflow
MonitoringPlanWorkflow
ScheduledMonitoringWorkflow
EventDrivenMonitoringWorkflow
ResearchRefreshWorkflow
ProbabilityRefreshWorkflow
RecommendationRefreshWorkflow
```

### 37.3 Temporal signals

Use Temporal signals for human and external events.

```text
ApprovalDecisionSignal
ManualResearchRequestSignal
PauseMonitoringSignal
ResumeMonitoringSignal
ExternalEventDetectedSignal
BudgetUpdatedSignal
ProjectedResolutionDateUpdatedSignal
```

### 37.4 Temporal timers

Temporal timers should manage scheduled checks.

```text
while monitoring_plan.active:
  wait until next scheduled check or signal
  run MonitoringCycleActivity
  if recommendation_required:
    run HumanApprovalWorkflow
```

### 37.5 Agents SDK role

Agents SDK agents perform bounded reasoning/tool work:

```text
MonitoringPlannerAgent
TriggerEvaluationAgent
ResearchRefreshAgent
DataEngineerAgent
ModelingAgent
RecommendationAgent
RiskReviewAgent
```

### 37.6 Sandbox workers

Sandbox workers execute:

```text
feature refresh scripts
model refresh scripts
dynamic extraction functions
validation scripts
report generation scripts
```

Temporal should call sandbox execution as an activity and persist all outputs as artifacts.

---

## 38. Monitoring Workflow Pseudocode

```python
async def monitoring_plan_workflow(monitoring_plan_id: str):
    plan = await load_monitoring_plan(monitoring_plan_id)

    while plan.status == "active":
        next_time = compute_next_check_time(plan)

        event = await wait_for_timer_or_signal(next_time)

        if event.type == "pause":
            await pause_plan(plan.id)
            continue

        if event.type == "external_trigger":
            run_type = classify_trigger(event.payload, plan)
        else:
            run_type = scheduled_run_type(plan)

        budget = await check_budget(plan.id, run_type)
        if not budget.allowed:
            await create_budget_pause_report(plan.id)
            await request_human_budget_approval(plan.id)
            continue

        monitoring_run = await start_monitoring_run(plan.id, run_type, event.payload)

        result = await execute_monitoring_run(monitoring_run.id)

        if result.requires_research:
            research_result = await run_research_refresh(result.research_mission_id)
            await update_evidence_and_kg(research_result)

        if result.requires_feature_refresh:
            feature_frame = await run_feature_refresh(plan.market_id)

        if result.requires_probability_refresh:
            probability_run = await run_probability_refresh(plan.market_id)

        if result.requires_new_recommendation:
            recommendation = await generate_recommendation(plan.market_id)
            decision = await run_human_approval(recommendation.id)
            await route_decision(decision)

        await update_monitoring_plan_state(plan.id)
```

---

## 39. Approval Router Pseudocode

```python
def route_approval_decision(decision):
    match decision.type:
        case "approve_as_is":
            create_trade_intent(decision.recommendation_id)
            execute_or_queue_trade_intent()
            ensure_monitoring_plan()

        case "approve_with_order_edits":
            create_trade_intent_with_edits(decision.edits)
            execute_or_queue_trade_intent()
            ensure_monitoring_plan()

        case "approve_hold_no_trade":
            save_hold_decision()
            ensure_monitoring_plan_if_needed()

        case "reject_end_workflow":
            save_rejection_reason()
            terminate_or_archive_workflow()

        case "reject_need_more_research":
            mission = compile_research_mission(decision.reason)
            run_research_refresh(mission.id)
            rerun_downstream_stages()

        case "reject_probability_model":
            create_model_revision_request(decision.reason)
            rerun_modeling_workflow()

        case "reject_resolution_analysis":
            rerun_resolution_analysis_workflow()
            rerun_forecast_spec_and_downstream()

        case "reject_data_quality":
            create_missing_data_requests(decision.reason)
            rerun_data_engineering_or_research()

        case "reject_risk_or_sizing":
            rerun_recommendation_workflow()

        case "request_manual_review":
            pause_workflow_for_manual_review()
```

---

## 40. Additional Database Tables for Decision and Monitoring

```text
approval_decisions
trade_intents
trade_execution_attempts
position_snapshots
projected_resolution_dates
monitoring_plans
monitoring_runs
event_trigger_configs
event_trigger_results
budget_policies
research_missions
monitoring_run_reports
recommendation_refreshes
workflow_pauses
manual_review_requests
```

---

## 41. Stop Conditions

Monitoring should stop when:

```text
market resolved
position closed and user does not want watch mode
projected resolution date passed and no further action possible
budget exhausted and user declines extension
human rejects and ends workflow
market liquidity disappears
market becomes untradeable
resolution rules become invalid or market cancelled
manual stop requested
```

---

## 42. Important Product Behavior

### 42.1 No silent position changes

Every new recommendation that changes position, risk, or order behavior should go through human approval unless the user has explicitly configured automation.

### 42.2 Human rejection is data

A rejection reason should not just be a note. It should route the workflow.

```text
Rejection reason -> next workflow stage
```

### 42.3 Monitoring is budgeted

The system should never run unlimited research just because a position exists.

### 42.4 Monitoring is both scheduled and event-driven

Cron checks catch slow-moving updates. Event triggers catch important sudden changes.

### 42.5 Every refresh creates a new version

Each monitoring cycle can produce:

```text
new ResearchContextVersion
new EvidenceLedgerVersion
new KGSnapshotVersion
new FeatureFrameVersion
new ProbabilityRunVersion
new RecommendationVersion
```

---

## 43. Critical Open Questions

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
11. Which recommendation changes require human approval versus notification only?
12. What is the default monitoring cadence by market type?
13. How should budget be allocated across research, data engineering, modeling, and monitoring?
14. How should event-driven trigger deduplication work?
15. When should a monitoring workflow terminate automatically?

---

## 44. Final System Mental Model

```text
Temporal is the durable operating system.
OpenAI Agents SDK provides specialist agents, tools, handoffs, tracing, and sandbox harnesses.
FastAPI is the external trigger and control surface.
Postgres is the system of record.
S3 is the artifact memory.
The knowledge graph is reusable world state.
The Forecast Specification is the bridge between research and modeling.
The Feature Frame is the bridge between data engineering and probability.
The Probability Run is the auditable forecast.
The Recommendation is the decision artifact.
The Approval Record is the human control point.
The Monitoring Plan is the live lifecycle controller.
```

The complete target system is:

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
  -> Human Approves / Edits / Rejects
  -> Trade / Hold / End / Reroute
  -> Monitor Until Resolution
  -> Scheduled and Event-Driven Research Refresh
  -> Probability Refresh
  -> Re-Recommendation
  -> Human Approval Again
  -> Outcome Learning
```
