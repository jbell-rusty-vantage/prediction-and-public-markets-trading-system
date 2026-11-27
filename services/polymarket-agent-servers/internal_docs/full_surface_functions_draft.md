You are working in a pnpm TypeScript monorepo for a Polymarket MCP/API project.

Your task is documentation and API mapping only.

Do not implement code.

Goal:
Create a comprehensive implementation map of the current Polymarket API surface so later agents can implement the MCP tools safely and systematically.

Core architecture decision:

- Use one MCP server initially: apps/polymarket-mcp.
- Internally modularize by API surface:
  - Gamma / discovery
  - CLOB public market data
  - CLOB authenticated account/order state
  - Data/Profile
  - Rewards/Rebates
  - WebSocket later
  - Execution tools disabled by default
- Do not split into multiple MCP servers yet.
- Later splits may be:
  - polymarket-read-mcp
  - polymarket-trade-mcp
  - polymarket-stream-mcp
- For now, use one server with capability gates.

Repository context:
apps/
polymarket-mcp/

packages/
polymarket-client/
polymarket-schemas/
polymarket-config/

tools/
polymarket-doctor/

Output files to create or update:

- docs/api-surface-map.md
- docs/tool-implementation-plan.md
- docs/auth-requirements.md
- docs/sdk-method-map.md
- docs/testing-plan.md
- docs/work-log.md

Primary research objective:
Map every Polymarket API endpoint you can find from the provided docs/API reference, not only the endpoints needed for the first milestone.

For every endpoint, document:

- API surface: Gamma, CLOB, Data, Profile, Rewards, Rebates, Bridge, Relayer, WebSocket, Tags, Series, Comments, Sports, Leaderboard, Builders, etc.
- endpoint name
- method and path if available
- documentation URL or section
- authentication requirement:
  - none
  - L1 wallet signature
  - L2 API key/HMAC
  - private/server-only
  - unknown / needs verification
- read/write/stream classification:
  - read-only
  - authenticated-read
  - dry-execution
  - live-execution
  - stream
  - operational/admin
- likely TypeScript SDK method if available
- whether raw HTTP fallback is needed
- proposed internal client function name
- proposed MCP tool name
- input parameters
- important output fields
- Zod schema required
- priority:
  - P0 = first read-only MCP/doctor milestone
  - P1 = authenticated-read / account state
  - P2 = dry execution and order-intent preview
  - P3 = live execution behind approval gates
  - P4 = streams, rewards, profile analytics, bridge/relayer, long-tail surfaces
  - Later = not needed soon, but document anyway
- minimal live test case
- edge cases / safety notes
- unknowns requiring verification

Be exhaustive:
Include all known surfaces from the provided reference:

Events:

- List events keyset pagination
- List events
- Get event by id
- Get event by slug
- Get event tags

Markets:

- List markets keyset pagination
- List markets
- Get market by id
- Get market by slug
- Get market tags by id
- Get market by token
- Get top holders for markets
- Get open interest
- Get live volume for an event

Orderbook & Pricing:

- Get order book
- Get order books
- Get market price
- Get market prices
- Get midpoint price
- Get midpoint prices
- Get spread
- Get spreads
- Get last trade price
- Get last trade prices
- Get prices history
- Get batch prices history
- Get fee rate
- Get fee rate by path parameter
- Get tick size
- Get tick size by path parameter
- Get CLOB market info
- Get server time

Orders:

- Post new order
- Cancel single order
- Get single order by ID
- Post multiple orders
- Get user orders
- Cancel multiple orders
- Cancel all orders
- Cancel orders for a market
- Get order scoring status
- Send heartbeat

Trades:

- Get trades
- Get builder trades

CLOB Markets:

- Get simplified markets
- Get sampling markets
- Get sampling simplified markets

Rebates:

- Get current rebated fees for a maker

Rewards:

- Get current active rewards configurations
- Get raw rewards for a specific market
- Get multiple markets with rewards
- Get earnings for user by date
- Get total earnings for user by date
- Get reward percentages for user
- Get user earnings and markets configuration

Profile:

- Get public profile by wallet address
- Get current positions for a user
- Get closed positions for a user
- Get user activity
- Get total value of a user's positions
- Get trades for a user or markets
- Get total markets a user has traded
- Get positions for a market
- Download accounting snapshot ZIP of CSVs

Leaderboard:

- Get trader leaderboard rankings

Builders:

- Get aggregated builder leaderboard
- Get daily builder volume time-series

Search:

- Search markets, events, and profiles

Tags:

- List tags
- Get tag by id
- Get tag by slug
- Get related tags by tag id
- Get related tags by tag slug
- Get tags related to tag id
- Get tags related to tag slug

Series:

- List series
- Get series by id

Comments:

- List comments
- Get comments by comment id
- Get comments by user address

Sports:

- Get sports metadata information
- Get valid sports market types
- List teams

Bridge:

- Get supported assets
- Create deposit addresses
- Get quote
- Get transaction status
- Create withdrawal addresses

Relayer:

- Submit transaction
- Get transaction by ID
- Get recent transactions for a user
- Get current nonce for a user
- Get relayer address and nonce
- Check if a safe is deployed
- Get all relayer API keys

WebSocket:

- Market Channel
- User Channel
- Sports Channel

Also review documentation sections:

- Polymarket 101
- Quickstart
- Core Concepts
- Markets & Events
- Prices & Orderbook
- Positions & Tokens
- Polymarket USD
- Order Lifecycle
- Resolution
- Market Data Overview
- Fetching Markets
- Trading Overview
- Trading Quickstart
- Orderbook
- Orders
- Client Reference
- Fees
- Gasless Transactions
- Negative Risk Markets
- Matching Engine Restarts
- CTF Tokens
- WebSocket
- Bridge

P0 tools to prioritize for the first implementation milestone:

- health_check
- get_server_time
- search_polymarket
- list_events
- get_event_by_id
- get_event_by_slug
- list_markets
- get_market_by_id
- get_market_by_slug
- get_market_by_token
- get_order_book
- get_order_books
- get_market_price
- get_midpoint_price
- get_spread
- get_last_trade_price
- get_prices_history
- get_fee_rate
- get_tick_size
- get_clob_market_info
- get_public_profile
- get_current_positions
- get_user_activity
- get_trades_for_user_or_markets

P1 authenticated-read tools:

- derive_api_credentials
- validate_auth
- get_user_orders
- get_single_order
- get_trades
- get_balance / get_allowances if available
- send_heartbeat

P2 dry-execution tools:

- validate_order_intent
- create_order_preview
- estimate_limit_fill
- estimate_market_fill
- build_cancel_preview

P3 live execution tools, documented but not implemented yet:

- post_order
- post_multiple_orders
- cancel_order
- cancel_multiple_orders
- cancel_market_orders
- cancel_all_orders

P4 WebSocket tools:

- start_market_stream
- stop_market_stream
- get_latest_book_delta
- start_user_stream
- stop_user_stream
- get_latest_user_trade_event
- get_stream_status

P4 aggregate tools:

- get_market_snapshot
- get_event_market_graph
- get_binary_market_execution_snapshot
- get_user_portfolio_snapshot
- get_reward_market_snapshot

Important design constraints:

- This MCP server is the primitive Polymarket API gateway.
- It must stay strategy-neutral.
- Do not add directional trading, arbitrage, market-making, forecasting, research-agent, Temporal, dashboard, or database implementation.
- Do not add generic arbitrary HTTP passthrough tools.
- Every future MCP tool should have explicit schemas.
- Execution tools must remain disabled by default.
- POLYMARKET_EXECUTION_MODE must default to disabled.
- Private keys and API credentials must remain server-side only.
- Never log private keys, signatures, API secrets, auth headers, or wallet secrets.

Documentation expectations:

1. docs/api-surface-map.md
   Use tables grouped by API surface.
   Each table should include:
   | Endpoint | Method/Path | Auth | Classification | SDK Method | Raw HTTP Needed | Client Function | MCP Tool | Priority | Test | Notes |

2. docs/tool-implementation-plan.md
   Organize the implementation sequence:

- Phase 0: repo foundation
- Phase 1: API surface map
- Phase 2: public read-only tools
- Phase 3: authenticated read-only tools
- Phase 4: dry execution/order intent
- Phase 5: live execution gates
- Phase 6: WebSocket service
- Phase 7: strategy-facing aggregate read helpers

For each phase include:

- tools
- client methods
- schemas
- tests
- exit criteria
- dependencies
- whether work can be parallelized

3. docs/auth-requirements.md
   Document:

- which surfaces are public
- which need L1 wallet signing
- which need L2 API credentials
- which need private key / funder address / chain ID
- expected env vars
- credential derivation flow
- safety rules
- failure modes
- how doctor tests should behave when credentials are missing

4. docs/sdk-method-map.md
   Document:

- TypeScript SDK package name
- import assumptions
- known or likely SDK client classes
- endpoint-to-SDK method mapping
- endpoints requiring raw HTTP fallback
- unknowns needing source/API verification

5. docs/testing-plan.md
   Document:

- unit tests for schemas
- normalization tests
- mocked API tests
- live doctor tests
- authenticated doctor tests
- skip behavior when secrets are unavailable
- no-live-execution guarantee
- representative sample market discovery flow

6. docs/work-log.md
   Append a work log entry:

- date
- files created/updated
- documentation completed
- major findings
- unknowns
- recommended next agent task

Quality bar:

- Prefer being comprehensive over being short.
- If exact paths or SDK method names are uncertain, write "needs verification" rather than guessing silently.
- Capture unknowns explicitly.
- Use consistent naming conventions for future tools and client methods.
- Make the docs useful enough that later agents can implement one API surface at a time without rereading all docs from scratch.

Do not implement code.
Do not run live trading.
Do not add strategy tools.
