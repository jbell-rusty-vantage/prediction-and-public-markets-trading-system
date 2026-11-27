Use this with your editor agent:

Set up a new pnpm TypeScript monorepo for a Polymarket MCP system.

Project goals:

- Multi-package pnpm workspace.
- TypeScript-first.
- Initial MCP server app for Polymarket primitive API access.
- Shared Polymarket client package wrapping Gamma/Data/CLOB APIs.
- Shared schemas package using Zod.
- Shared config package for env parsing.
- No trading execution yet. Read-only and authenticated-read scaffolding only.
- Execution tools may exist as disabled stubs, but must not post orders.

Create this structure:

apps/
polymarket-mcp/
src/
index.ts
server.ts
tools/
health.ts
discovery.ts
marketData.ts
profile.ts
account.ts
execution.disabled.ts
transport/
stdio.ts
package.json
tsconfig.json

packages/
polymarket-client/
src/
index.ts
gamma/
client.ts
events.ts
markets.ts
search.ts
clob/
client.ts
public.ts
auth.ts
account.ts
orders.disabled.ts
data/
client.ts
profile.ts
http/
fetchJson.ts
errors.ts
rateLimit.ts
types.ts
package.json
tsconfig.json

polymarket-schemas/
src/
index.ts
common.ts
events.ts
markets.ts
orderbook.ts
profile.ts
account.ts
execution.ts
package.json
tsconfig.json

polymarket-config/
src/
index.ts
env.ts
package.json
tsconfig.json

tools/
polymarket-doctor/
src/
index.ts
package.json
tsconfig.json

Create root files:

- package.json
- pnpm-workspace.yaml
- tsconfig.base.json
- .gitignore
- .env.example
- README.md

Use:

- pnpm
- TypeScript
- tsx
- zod
- dotenv
- @modelcontextprotocol/sdk
- @polymarket/clob-client-v2 if available from npm
- eslint/prettier only if lightweight and non-disruptive

Root package scripts:

- "build": "pnpm -r build"
- "typecheck": "pnpm -r typecheck"
- "dev:mcp": "pnpm --filter polymarket-mcp dev"
- "polymarket:doctor": "pnpm --filter polymarket-doctor dev"

Environment variables:

- POLYMARKET_GAMMA_BASE_URL=https://gamma-api.polymarket.com
- POLYMARKET_CLOB_BASE_URL=https://clob.polymarket.com
- POLYMARKET_DATA_BASE_URL=https://data-api.polymarket.com
- POLYMARKET_EXECUTION_MODE=disabled
- POLYMARKET_PRIVATE_KEY=
- POLYMARKET_FUNDER_ADDRESS=
- POLYMARKET_CHAIN_ID=137

Implement:

1. A shared env parser in packages/polymarket-config using Zod.
2. A fetchJson helper with timeout, typed errors, and basic retry/backoff for 429 and 5xx.
3. A simple rate limiter abstraction, even if initially in-memory.
4. Gamma client functions:
   - listEvents
   - getEventById
   - getEventBySlug
   - listMarkets
   - getMarketById
   - getMarketBySlug
   - searchPolymarket
5. CLOB public client functions:
   - getServerTime
   - getOrderBook
   - getOrderBooks
   - getMarketPrice
   - getMidpointPrice
   - getSpread
   - getLastTradePrice
   - getPricesHistory
   - getClobMarketInfo
6. Profile/Data client functions:
   - getPublicProfile
   - getCurrentPositions
   - getUserActivity
   - getTradesForUserOrMarkets
7. MCP tools exposing the read-only functions above.
8. Disabled execution tools:
   - validateOrderIntent
   - createOrderPreview
   - postOrder disabled with explicit error unless POLYMARKET_EXECUTION_MODE is not disabled, but do not implement live posting yet.

Important design constraints:

- Keep Polymarket MCP primitive and strategy-neutral.
- Do not implement research, forecasting, Temporal, strategy orchestration, or dashboard code in this repo slice.
- All tool inputs and outputs should be Zod-validated.
- Keep private keys server-side only.
- No live order posting in this first milestone.
- Organize code so strategy MCP can later import the shared client/schemas packages.
- Prefer explicit typed functions over generic pass-through HTTP calls.
- Add clear TODO comments where exact Polymarket endpoint shapes need final verification.

Create a README with:

- project purpose
- setup instructions
- environment variables
- available scripts
- execution safety policy
- first milestone exit criteria

After generating files, run:

- pnpm install
- pnpm typecheck
- pnpm build

Fix any TypeScript errors. Do not add unrelated features.
