import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  getClobMarketInfo,
  getFeeRate,
  getLastTradePrice,
  getLastTradePrices,
  getMarketPrice,
  getMarketPrices,
  getMidpointPrice,
  getMidpointPrices,
  getOrderBook,
  getOrderBooks,
  getPricesHistory,
  getServerTime,
  getSpread,
  getSpreads,
  getTickSize
} from "polymarket-client";
import {
  batchPriceRequestInputSchema,
  batchTokenInputSchema,
  conditionIdInputSchema,
  emptyInputSchema,
  getMarketPriceInputSchema,
  getOrderBooksInputSchema,
  pricesHistoryInputSchema,
  tokenIdInputSchema
} from "polymarket-schemas";
import { runTool } from "../response.js";

export function registerClobPublicMarketDataTools(server: McpServer): void {
  server.registerTool(
    "get_server_time",
    {
      description: "Get the public CLOB server Unix timestamp.",
      inputSchema: emptyInputSchema
    },
    async (input) => runTool((value) => getServerTime(emptyInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_order_book",
    {
      description: "Get a normalized public CLOB order book for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getOrderBook(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_order_books",
    {
      description: "Get normalized public CLOB order books for up to 25 CLOB outcome token ids.",
      inputSchema: getOrderBooksInputSchema
    },
    async (input) => runTool((value) => getOrderBooks(getOrderBooksInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_market_price",
    {
      description: "Get the public CLOB market price for a CLOB outcome token id and BUY/SELL side.",
      inputSchema: getMarketPriceInputSchema
    },
    async (input) => runTool((value) => getMarketPrice(getMarketPriceInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_market_prices",
    {
      description: "Get public CLOB market prices for up to 25 token/side pairs.",
      inputSchema: batchPriceRequestInputSchema
    },
    async (input) => runTool((value) => getMarketPrices(batchPriceRequestInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_midpoint_price",
    {
      description: "Get the public CLOB midpoint price for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getMidpointPrice(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_midpoint_prices",
    {
      description: "Get public CLOB midpoint prices for up to 25 CLOB outcome token ids.",
      inputSchema: batchTokenInputSchema
    },
    async (input) => runTool((value) => getMidpointPrices(batchTokenInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_spread",
    {
      description: "Get the public CLOB spread for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getSpread(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_spreads",
    {
      description: "Get public CLOB spreads for up to 25 CLOB outcome token ids.",
      inputSchema: batchTokenInputSchema
    },
    async (input) => runTool((value) => getSpreads(batchTokenInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_last_trade_price",
    {
      description: "Get the public CLOB last trade price for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getLastTradePrice(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_last_trade_prices",
    {
      description: "Get public CLOB last trade prices for up to 25 CLOB outcome token ids.",
      inputSchema: batchTokenInputSchema
    },
    async (input) => runTool((value) => getLastTradePrices(batchTokenInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_prices_history",
    {
      description: "Get public CLOB price history for one outcome token id using an interval or explicit time range.",
      inputSchema: pricesHistoryInputSchema
    },
    async (input) => runTool((value) => getPricesHistory(pricesHistoryInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_fee_rate",
    {
      description: "Get the public CLOB base fee rate for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getFeeRate(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_tick_size",
    {
      description: "Get the public CLOB minimum tick size for a CLOB outcome token id.",
      inputSchema: tokenIdInputSchema
    },
    async (input) => runTool((value) => getTickSize(tokenIdInputSchema.parse(value)), input)
  );

  server.registerTool(
    "get_clob_market_info",
    {
      description: "Get public CLOB market metadata by condition id.",
      inputSchema: conditionIdInputSchema
    },
    async (input) => runTool((value) => getClobMarketInfo(conditionIdInputSchema.parse(value)), input)
  );
}
