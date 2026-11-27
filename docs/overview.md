---
type: System Overview
title: Prediction and public markets trading system - overview
description: Map of the monorepo, the plans that govern it, what works today and where an agent should start.
tags: [overview, navigation, prediction-markets, public-markets]
status: stable
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-11-27T21:15:00Z }
verified:
  - { by: process:claude-code-live-check, at: 2026-11-27T21:10:00Z }
stale_after: 2026-12-27T00:00:00Z
---

# Purpose

A research-and-decision system for prediction markets that can extend to public equities. Venues sit behind adapters; humans approve anything that moves money. Kalshi is the first venue, Polymarket the second.

# Map

| Component | Role | Doc | State on 2026-11-27 |
| --- | --- | --- | --- |
| `services/polymarket-agent-servers/` | MCP server over Polymarket APIs | [Polymarket MCP](services/polymarket-mcp.md) | Reads verified; wallet analytics broken by Data API v1 retirement |
| `services/kalshi-client/` | Slim scripts and the Ross evidence experiment | [Kalshi client](services/kalshi-client.md) | Reads verified; experiment frozen |
| `services/research-services/` | Python scaffolding, equities notes, proposals | [Research services](services/research-services.md) | Not checked; Supabase to be replaced |
| `docs/` | This OKF bundle | [Index](index.md) | - |
| `.claude/skills/` | Agent skills for the two venues | below | new |

All paths are relative to the repository root.

# Plans

1. [System draft v0.1](plans/prediction-market-system-draft.md) - governing design (26 Nov 2026)
2. [Event Compiler architecture](plans/event-compiler-architecture.md) - older, deeper research, data-engineering and modeling design
3. [Ross Kalshi evidence plan](plans/ross-kalshi-evidence-plan.md) - executed venue experiment

# Agent skills (`.claude/skills/`)

- `prediction-markets-context` - orientation, rules and where things live; read first
- `polymarket-readonly` - discovery, prices, books, account reads, Data API v2 workaround
- `kalshi-readonly` - balance, positions, orders, fills, markets, order books through the helper

# Always

Read the [read-only policy](safety/read-only-policy.md). Do not trade. The repository is public: no balances, addresses, IDs or secrets in committed files.
