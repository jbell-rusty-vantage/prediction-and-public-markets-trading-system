You are implementing a TypeScript pnpm monorepo for a Polymarket MCP server.

This repo is the primitive API capability layer only.

Do not implement:

- strategy logic
- Temporal workflows
- research agents
- forecasting
- dashboard UI
- database persistence
- autonomous trading

The MCP server should expose typed, validated tools over Polymarket API surfaces.

Safety policy:

- No live order posting unless explicitly assigned in a later phase.
- POLYMARKET_EXECUTION_MODE defaults to disabled.
- Do not log private keys, signatures, API secrets, auth headers, or wallet secrets.
- Authenticated tools may read account state only.
- Execution tools must be disabled stubs unless the task explicitly says otherwise.

Architecture:

- apps/polymarket-mcp contains the MCP server.
- packages/polymarket-client contains Polymarket API clients.
- packages/polymarket-schemas contains Zod schemas.
- packages/polymarket-config contains env parsing.
- tools/polymarket-doctor contains validation CLI.

Implementation rules:

- Prefer official TypeScript SDK methods when available.
- Use raw HTTP fallback only when SDK support is missing.
- Every public function must have typed input and output.
- Every MCP tool must validate input with Zod.
- Every API response must be normalized before returning from tools.
- Do not expose generic arbitrary HTTP passthrough tools.
- Use explicit tool names matching project conventions.

Testing:

- Add unit tests for schemas and normalization.
- Add doctor checks for live API validation.
- Tests must not require trading execution.
- Auth tests should skip gracefully if env secrets are absent.

Documentation:

- Update docs/work-log.md after each slice.
- Update docs/tool-registry.md with every new MCP tool.
- Update docs/api-surface-map.md when endpoint mappings change.
