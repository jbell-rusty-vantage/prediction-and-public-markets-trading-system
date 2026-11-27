# Prediction and public markets trading system: agent context

**Do not trade.** No orders, cancels, amendments, transfers, key operations or signing-for-posting without an explicit instruction in the current session. See `docs/safety/read-only-policy.md`.

- Start with `docs/index.md` (an OKF bundle: front matter gives type, status, sources, verification and staleness).
- Governing design: `docs/plans/prediction-market-system-draft.md` (source `docs/Prediction-Market-System-Draft.docx`). Research and modeling depth: `docs/plans/event-compiler-architecture.md`. Kalshi experiment: `docs/plans/ross-kalshi-evidence-plan.md`.
- Skills in `.claude/skills/`: `prediction-markets-context`, `polymarket-readonly`, `kalshi-readonly`.
- Components under `services/`: `polymarket-agent-servers` (MCP server, pnpm), `kalshi-client` (slim node scripts), `research-services` (python/uv scaffolding).
- Run Polymarket with `LIVE_TRADING_ENABLED=false LIVE_CANCEL_ENABLED=false` in the process environment, always.
- The GitHub repo is public: no balances, wallet addresses, order IDs, positions or secrets in committed files.
- Validate docs with `python -I -X utf8 tools/validate_okf.py docs`.
