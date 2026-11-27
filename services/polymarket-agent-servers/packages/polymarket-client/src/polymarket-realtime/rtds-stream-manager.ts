import { PolymarketWsClient } from "./polymarket-ws-client.js";
import { RingBuffer } from "./ring-buffer.js";

const RTDS_WS_URL = "wss://ws-live-data.polymarket.com";

export type RtdsSubscription = {
  topic:
    | "crypto_prices"
    | "crypto_prices_chainlink"
    | "equity_prices"
    | "comments";
  type: string;
  filters?: string;
  gamma_auth?: {
    address: string;
  };
};

export type RtdsEvent = {
  sequence: number;
  receivedAt: string;
  topic?: string;
  type?: string;
  raw: unknown;
};

export class RtdsStreamManager {
  private client?: PolymarketWsClient;
  private sequence = 0;
  private subscriptions: RtdsSubscription[] = [];
  private events = new RingBuffer<RtdsEvent>(5_000);
  private latestPriceBySymbol = new Map<string, RtdsEvent>();

  connect() {
    if (this.client) return;

    this.client = new PolymarketWsClient({
      url: RTDS_WS_URL,
      name: "polymarket-rtds",
      heartbeatMs: 5_000,
      onOpenSubscribe: (ws) => {
        if (this.subscriptions.length > 0) {
          ws.send(
            JSON.stringify({
              action: "subscribe",
              subscriptions: this.subscriptions,
            }),
          );
        }
      },
    });

    this.client.on("open", () => console.log("[rtds] open"));
    this.client.on("close", (e) => console.log("[rtds] close", e));
    this.client.on("error", (e) => console.error("[rtds] error", e));
    this.client.on("message", (msg) => this.handleMessage(msg));

    this.client.connect();
  }

  subscribe(subscriptions: RtdsSubscription[]) {
    this.connect();
    this.subscriptions.push(...subscriptions);

    this.client?.sendJson({
      action: "subscribe",
      subscriptions,
    });
  }

  unsubscribe(subscriptions: RtdsSubscription[]) {
    this.subscriptions = this.subscriptions.filter((existing) => {
      return !subscriptions.some(
        (s) =>
          s.topic === existing.topic &&
          s.type === existing.type &&
          s.filters === existing.filters,
      );
    });

    this.client?.sendJson({
      action: "unsubscribe",
      subscriptions,
    });
  }

  subscribeCryptoBinance(symbols?: string[]) {
    this.subscribe([
      {
        topic: "crypto_prices",
        type: "update",
        filters: symbols?.length ? symbols.join(",") : undefined,
      },
    ]);
  }

  subscribeCryptoChainlink(symbol?: string) {
    this.subscribe([
      {
        topic: "crypto_prices_chainlink",
        type: "*",
        filters: symbol ? JSON.stringify({ symbol }) : "",
      },
    ]);
  }

  subscribeEquityPrice(symbol: string, includeSnapshots = true) {
    this.subscribe([
      {
        topic: "equity_prices",
        type: includeSnapshots ? "*" : "update",
        filters: JSON.stringify({ symbol }),
      },
    ]);
  }

  subscribeComments(
    type:
      | "comment_created"
      | "comment_removed"
      | "reaction_created"
      | "reaction_removed" = "comment_created",
  ) {
    this.subscribe([
      {
        topic: "comments",
        type,
      },
    ]);
  }

  getRecentEvents(limit = 100) {
    return this.events.latest(limit);
  }

  getLatestPrices() {
    return [...this.latestPriceBySymbol.entries()].map(([symbol, event]) => ({
      symbol,
      event,
    }));
  }

  close() {
    this.client?.close();
    this.client = undefined;
  }

  private handleMessage(raw: unknown) {
    const msg = raw as any;

    const event: RtdsEvent = {
      sequence: ++this.sequence,
      receivedAt: new Date().toISOString(),
      topic: msg?.topic,
      type: msg?.type,
      raw,
    };

    this.events.push(event);

    const symbol = msg?.payload?.symbol;
    if (symbol) {
      this.latestPriceBySymbol.set(String(symbol).toLowerCase(), event);
    }
  }
}
