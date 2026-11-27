# Ross evidence experiment

Run from this directory. SDK is pinned to 3.37.0; writes use its V2 schema (string `count`, `side: bid`, `price`).

```
node --test experiment.test.cjs
node --env-file=.env experiment.cjs
node --env-file=.env experiment.cjs --live
node --env-file=.env experiment.cjs --reconcile
```

Default is read-only. `--live` runs fresh checks then submits at most one original 0.01-contract Yes buy, post-only, at $0.01, with a 30-second scheduled expiry. It immediately attempts cancellation of remaining quantity. A $0.03 conservative reservation covers this single minimum-size order including cent rounding and is never released, even after rejection, cancellation or settlement. The durable $10 cap is cumulative for this module; external trades must be accounted for separately before execution. Unsupported fee settings, unknown exchange index, inadequate correct-index funds, resting orders, an existing qualifying original 0.01 record, unverified tick grid, or close within two minutes block new writes. No transfers or top-ups occur.

An unresolved attempt blocks subsequent creates. Read-only `--reconcile` searches all current orders on its market/index by the persisted client ID, fetches fills and balances, and records terminal state. `--live --reconcile` permits one cancellation only if none was already attempted. No automatic write retries exist. A crash leaves `run.lock`; verify no executor is active before manually removing that lock. Never remove/reset the ledger to resume trading. Failed/ambiguous writes retain reservations and require investigation; absence from a lagging read does not resolve an attempt.

`.private-evidence/` is gitignored local operational storage. JSONL evidence uses a whitelist and stable HMAC aliases for order/fill IDs; ledger.json necessarily retains actual order/client IDs for reconciliation. No keys, headers or raw SDK errors are recorded. Files inherit local directory access controls on Windows: inspect ACLs before sharing. Evidence remains private and is not uploaded. Account precision is explicitly unknown.

`node analyze-fees.cjs input.json` performs exact integer microdollar calculations under both balance grids. Input is one order's execution-ordered buys: `{"fills":[{"fill_id":"alias","quantity":"0.01","price":"0.4","rate":"0.07","fee_cost":"0.006000"}],"terminal_status":"executed","observed_through":"UTC timestamp"}`. Determine actual maker/taker rate from the observed fee schedule; the CLI never invents it. It deduplicates reported fill IDs, compares per-fill and adjacent same-price combined predictions, and retains terminal residuals. This does not prove counterparty ownership, internal grouping, a terminal credit, or both member precision policies.

This small module deliberately spends only on acceptance. It does not manufacture partial fills or force execution to collect the other cases. Current REST reads may omit older historical orders; archival records, statements, later settlement checks and exchange explanations remain separate work. Read-only snapshots record pre/post balances but do not isolate unrelated activity or classify collateral release as a refund.

## Live trial modes and reporting (2026-11-25)
Only one executor may run. The durable private ledger reserves $0.03 for the original-size trial, $0.99 for the single 1-contract IOC trial, and $0.19 each for the partial-fill trials. These conservative reservations differ from actual spend. Each special trial is single-use. The original price and target risk limits are fixed for this investigation and the target ticker is discovered at runtime.

- --live --fill-test submits one capped immediate-or-cancel buy to observe a taker fee.
- --live --partial-expire or --live --partial-cancel watches the best ask for a small, naturally available quantity. When feasible the requested amount exceeds that quantity by 0.01. If no suitable ask appears, it instead joins the best bid for 0.15 contract, with a short expiry. Liquidity can move, so full fills, no fills, and post-only rejections are possible.
- --reconcile reads outstanding attempts; --live --reconcile can attempt cancellation of an outstanding order. Do not replay a create on timeout. Consult the private ledger before new writes.
- After any writes and again after settlement, run node --env-file=.env ross-snapshot.cjs and node ross-report.cjs. The former exports whitelisted private API fields using ordinal aliases, the latter calculates the fee comparisons from that export. Both currently target this dated investigation. The original execution handoff predates the authorized internal funding; the latest evidence and report supersede it.
Optional --depth with a partial mode raises its one-time reservation to $3.50 (per mode) and maximum principal to $3.20 to seek natural matches. Compare actual results in the masked evidence export. No unattended scheduler is enabled.
