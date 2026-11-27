Yes: one MCP server initially, internally modularized by API surface. Split into multiple MCP servers only when operational boundaries force it.

Recommendation

Start with:

polymarket-mcp
gamma tools
clob public tools
clob authenticated tools
data/profile tools
websocket tools later
execution tools disabled by default

Do not create separate MCP servers yet. The API surface is sprawling, but the domain boundary is still one thing: Polymarket primitive access. Multiple servers too early will create duplicated auth, duplicated rate limiting, duplicated schemas, and worse Cursor ergonomics.

Later split only if needed:

polymarket-read-mcp
polymarket-trade-mcp
polymarket-stream-mcp

But for now, use one server with capability gates.

First unit of work: Polymarket API Doctor + read-only MCP core

Build a TypeScript package that proves the entire foundation:

pnpm polymarket:doctor
pnpm polymarket:mcp
Slice 1A — monorepo skeleton
apps/
polymarket-mcp/

packages/
polymarket-client/
polymarket-schemas/
polymarket-config/
Slice 1B — API doctor CLI

Validate:

Gamma API
list events
get event by slug
list markets
search

CLOB public
get server time
get CLOB market info
get order book
get midpoint
get spread
get last trade price
get price history

Data/Profile
get public profile
get positions by user
get activity/trades

Polymarket’s official docs currently describe the system as three main APIs: Gamma for market/event discovery, CLOB for order book/trading, and Data for user positions/activity/analytics. CLOB V2 is the current integration target; the migration docs state V2 changes contracts, backend, and collateral token assumptions.

Slice 1C — MCP read-only tools

Implement only these first:

health_check
get_server_time

search_polymarket
list_events
get_event_by_id
get_event_by_slug
list_markets
get_market_by_id
get_market_by_slug
get_market_by_token

get_order_book
get_order_books
get_market_price
get_midpoint_price
get_spread
get_last_trade_price
get_prices_history
get_fee_rate
get_tick_size
get_clob_market_info

get_public_profile
get_current_positions
get_user_activity
get_trades_for_user_or_markets
Second unit of work: authenticated account surface

Add auth, but still no live execution.

derive_api_credentials
validate_auth
get_user_orders
get_single_order
get_trades
get_balance / allowances if available through SDK/API
send_heartbeat

Keep secrets server-side only. Official docs list TypeScript, Python, and Rust clients as supporting the full CLOB API including market data, order management, and auth; TypeScript remains a good MCP-first choice.

Third unit of work: order intent + dry execution

No live post yet.

validate_order_intent
create_order_preview
estimate_limit_fill
estimate_market_fill
build_cancel_preview

This is where we introduce:

strategy_intent_id
client_order_id
idempotency_key
approval_required
risk_context
Fourth unit of work: live execution behind hard gates

Only after the above is reliable:

post_order
post_multiple_orders
cancel_order
cancel_multiple_orders
cancel_market_orders
cancel_all_orders

Default mode:

POLYMARKET_EXECUTION_MODE=disabled

Allowed values:

disabled
paper
live_requires_approval
live
Fifth unit of work: WebSocket service

Do this after REST is stable.

subscribe_market_channel
subscribe_user_channel
subscribe_sports_channel

For MCP, I would not expose raw infinite streams directly first. I’d expose stream-managed tools:

start_market_stream
stop_market_stream
get_latest_book_delta
get_latest_user_trade_event
get_stream_status
Sixth unit of work: strategy-facing aggregates

These are still in Polymarket MCP, but read-only compositional helpers:

get_market_snapshot
get_event_market_graph
get_binary_market_execution_snapshot
get_user_portfolio_snapshot
get_reward_market_snapshot

These become the substrate for the later Strategy MCP server.
