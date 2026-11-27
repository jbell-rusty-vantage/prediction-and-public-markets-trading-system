---
type: Service
title: Research services (Python scaffolding)
description: Python 3.12 uv project with equity-research helpers, an SEC filings lookup, a purchase-spend report, architecture proposals, and a Supabase CLI config. Not part of the 2026-11-27 verification.
resource: ../../services/research-services
tags: [service, research, python, uv, supabase, equities]
status: draft
service_state: scaffolding; not checked on 2026-11-27 by request
language: python 3.12 (uv)
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
stale_after: 2026-12-27T00:00:00Z
sources:
  - id: equities
    resource: ../../services/research-services/EQUITIES.md
    title: Equity research notes
---

# Contents

| Path | Purpose |
| --- | --- |
| `filings.py` | `python filings.py <TICKER>` lists recent SEC filings with document links. Needs `SEC_USER_AGENT` (application name and contact email) |
| `portfolio.py` | `python portfolio.py` summarizes buy-side spend from `private/purchases.csv` (gitignored) |
| `EQUITIES.md` | Journal format, broker activity guides, research watchlist |
| `robinhood-codex.ps1`, `.codex/` | Launch and config for the Codex plus Robinhood MCP connection (`.codex/` is gitignored) |
| `main.py` | Typing demo, not part of the system |
| `.cursor/architecture_proposals/` | The two Event Compiler proposals, see [Event Compiler architecture](../plans/event-compiler-architecture.md) |
| `supabase/config.toml` | Supabase CLI local config only |

# Status and decisions

- **Supabase:** the free project previously used is not functional and will be replaced. Nothing in the repository depends on a live Supabase instance today.
- **Public-market side** of the design (equities) is limited to journal files and the SEC lookup. The system draft's public-market extension has no code yet.
- The research pipeline described by the Event Compiler plan is not implemented.
- This service reads personal purchase data; keep `private/` out of version control.
