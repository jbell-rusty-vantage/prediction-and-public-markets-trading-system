import { PolymarketWsClient } from "./polymarket-ws-client.js";
import { RingBuffer } from "./ring-buffer.js";
import type { MarketSnapshot, StreamEvent, StreamPolicy } from "./types.js";

const MARKET_WS_URL = "wss://ws-subscriptions-clob.polymarket.com/ws/market";

export class MarketStreamManager {
  private client?: PolymarketWsClient;
  private sequence = 0;
  private subscribedAssetIds = new Set<string>();
  private events = new RingBuffer<StreamEvent>(2_000);
  private snapshots = new Map<string, MarketSnapshot>();

  private policy: StreamPolicy = {
    minIntervalMs: 1_000,
    maxEventsPerRead: 100,
    coalesceByAsset: true,
  };

  connect() {
    if (this.client) return;

    this.client = new PolymarketWsClient({
      url: MARKET_WS_URL,
      name: "polymarket-market",
      onOpenSubscribe: (ws) => {
        if (this.subscribedAssetIds.size > 0) {
          ws.send(
            JSON.stringify({
              assets_ids: [...this.subscribedAssetIds],
              type: "market",
              custom_feature_enabled: true,
            }),
          );
        }
      },
    });

    this.client.on("message", (msg) => this.handleMessage(msg));
    this.client.on("open", () => console.log("[market] open"));
    this.client.on("close", (e) => console.log("[market] close", e));
    this.client.on("error", (e) => console.error("[market] error", e));

    this.client.connect();
  }

  subscribe(assetIds: string[]) {
    this.connect();

    for (const id of assetIds) this.subscribedAssetIds.add(id);

    if (this.client?.isOpen()) {
      this.client.sendJson({
        assets_ids: assetIds,
        type: "market",
        operation: "subscribe",
        custom_feature_enabled: true,
      });
    }
  }

  unsubscribe(assetIds: string[]) {
    for (const id of assetIds) this.subscribedAssetIds.delete(id);

    if (this.client?.isOpen()) {
      this.client.sendJson({
        assets_ids: assetIds,
        operation: "unsubscribe",
      });
    }
  }

  getSnapshot(assetIds?: string[]) {
    const ids = assetIds ?? [...this.snapshots.keys()];

    return {
      sequence: this.sequence,
      assets: ids.map((id) => this.snapshots.get(id)).filter(Boolean),
    };
  }

  getRecentEvents(limit = this.policy.maxEventsPerRead) {
    return this.events.latest(limit);
  }

  setPolicy(policy: Partial<StreamPolicy>) {
    this.policy = { ...this.policy, ...policy };
    return this.policy;
  }

  close() {
    this.client?.close();
    this.client = undefined;
  }

  private handleMessage(raw: unknown) {
    const sequence = ++this.sequence;
    const receivedAt = new Date().toISOString();

    const event: StreamEvent = {
      sequence,
      channel: "market",
      receivedAt,
      raw,
    };

    this.events.push(event);

    const messages = Array.isArray(raw) ? raw : [raw];

    for (const msg of messages) {
      if (!msg || typeof msg !== "object") continue;

      const m = msg as Record<string, any>;
      const assetId = m.asset_id ?? m.assetId ?? m.token_id ?? m.tokenId;

      if (!assetId) continue;

      const previous = this.snapshots.get(String(assetId));

      this.snapshots.set(String(assetId), {
        assetId: String(assetId),
        sequence,
        lastUpdateAt: receivedAt,
        bestBid: m.best_bid ?? m.bestBid ?? previous?.bestBid,
        bestAsk: m.best_ask ?? m.bestAsk ?? previous?.bestAsk,
        lastTradePrice:
          m.price ?? m.last_trade_price ?? previous?.lastTradePrice,
        raw: msg,
      });
    }
  }
}
