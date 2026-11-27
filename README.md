# Prediction & Public Markets Trading System

Monorepo (early stage; expect refactors).

- `services/polymarket-agent-servers` – Polymarket agent/MCP servers (pnpm workspace, TypeScript)
- `services/kalshi-client` – Kalshi client and experiments (Node)
- `services/research-services` – research, ingestion and data-analysis services (Python, uv)
- `docs/` – design drafts
- `docs/` - OKF knowledge bundle: start at [docs/index.md](docs/index.md). The governing design is [the system draft](docs/plans/prediction-market-system-draft.md)
- `.claude/skills/` - agent skills (`prediction-markets-context`, `polymarket-readonly`, `kalshi-readonly`)
- `AGENTS.md` - agent context and the **no-trade rule**; see [read-only policy](docs/safety/read-only-policy.md)
- `tools/validate_okf.py` - validate the docs bundle: `python -I -X utf8 tools/validate_okf.py docs`

Status as of 2026-11-27: Polymarket and Kalshi reads verified with live credentials; Polymarket wallet analytics tools are broken by the Data API v1 retirement. See [verification report](docs/reports/verification-2026-11-27.md).
