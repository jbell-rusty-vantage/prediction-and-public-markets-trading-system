import { env, assertUserChannelEnv } from "./config.js";
import { PolymarketWsClient } from "./polymarket-ws-client.js";
import { RingBuffer } from "./ring-buffer.js";
import type { StreamEvent } from "./types.js";

const USER_WS_URL = "wss://ws-subscriptions-clob.polymarket.com/ws/user";

export class UserStreamManager {
  private client?: PolymarketWsClient;
  private sequence = 0;
  private subscribedConditionIds = new Set<string>();
  private events = new RingBuffer<StreamEvent>(2_000);

  connect() {
    assertUserChannelEnv();

    if (this.client) return;

    this.client = new PolymarketWsClient({
      url: USER_WS_URL,
      name: "polymarket-user",
      onOpenSubscribe: (ws) => {
        if (this.subscribedConditionIds.size > 0) {
          ws.send(
            JSON.stringify(
              this.subscriptionPayload([...this.subscribedConditionIds]),
            ),
          );
        }
      },
    });

    this.client.on("message", (msg) => this.handleMessage(msg));
    this.client.on("open", () => console.log("[user] open"));
    this.client.on("close", (e) => console.log("[user] close", e));
    this.client.on("error", (e) => console.error("[user] error", e));

    this.client.connect();
  }

  subscribe(conditionIds: string[]) {
    this.connect();

    for (const id of conditionIds) this.subscribedConditionIds.add(id);

    if (this.client?.isOpen()) {
      this.client.sendJson({
        markets: conditionIds,
        operation: "subscribe",
      });
    }
  }

  unsubscribe(conditionIds: string[]) {
    for (const id of conditionIds) this.subscribedConditionIds.delete(id);

    if (this.client?.isOpen()) {
      this.client.sendJson({
        markets: conditionIds,
        operation: "unsubscribe",
      });
    }
  }

  getRecentEvents(limit = 100) {
    return this.events.latest(limit);
  }

  close() {
    this.client?.close();
    this.client = undefined;
  }

  private subscriptionPayload(conditionIds: string[]) {
    return {
      auth: {
        apiKey: env.polymarketApiKey,
        secret: env.polymarketApiSecret,
        passphrase: env.polymarketApiPassphrase,
      },
      markets: conditionIds,
      type: "user",
    };
  }

  private handleMessage(raw: unknown) {
    this.events.push({
      sequence: ++this.sequence,
      channel: "user",
      receivedAt: new Date().toISOString(),
      raw,
    });
  }
}
