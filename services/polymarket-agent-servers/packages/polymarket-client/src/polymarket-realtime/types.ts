export type ChannelType = "market" | "user";

export type StreamPolicy = {
  minIntervalMs: number;
  maxEventsPerRead: number;
  coalesceByAsset: boolean;
};

export type StreamEvent = {
  sequence: number;
  channel: ChannelType;
  receivedAt: string;
  raw: unknown;
};

export type MarketSnapshot = {
  assetId: string;
  sequence: number;
  lastUpdateAt: string;
  bestBid?: string;
  bestAsk?: string;
  lastTradePrice?: string;
  raw?: unknown;
};
