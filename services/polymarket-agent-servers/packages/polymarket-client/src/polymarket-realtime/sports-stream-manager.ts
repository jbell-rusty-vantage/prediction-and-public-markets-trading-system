import WebSocket from "ws";
import { RingBuffer } from "./ring-buffer.js";

const SPORTS_WS_URL = "wss://sports-api.polymarket.com/ws";

export type SportsEvent = {
  sequence: number;
  receivedAt: string;
  raw: unknown;
};

export class SportsStreamManager {
  private ws?: WebSocket;
  private sequence = 0;
  private events = new RingBuffer<SportsEvent>(2_000);
  private latestByGameId = new Map<string, SportsEvent>();

  connect() {
    if (this.ws) return;

    this.ws = new WebSocket(SPORTS_WS_URL);

    this.ws.on("open", () => console.log("[sports] open"));

    this.ws.on("message", (data) => {
      const text = data.toString();

      if (text === "ping") {
        this.ws?.send("pong");
        return;
      }

      const raw = JSON.parse(text);
      const event = {
        sequence: ++this.sequence,
        receivedAt: new Date().toISOString(),
        raw,
      };

      this.events.push(event);

      const gameId = raw?.gameId ?? raw?.game_id ?? raw?.slug;
      if (gameId) this.latestByGameId.set(String(gameId), event);
    });

    this.ws.on("close", () => {
      console.log("[sports] closed");
      this.ws = undefined;
      setTimeout(() => this.connect(), 2_000);
    });

    this.ws.on("error", (err) => console.error("[sports] error", err));
  }

  getRecentEvents(limit = 50) {
    return this.events.latest(limit);
  }

  getLatestGames() {
    return [...this.latestByGameId.values()];
  }

  close() {
    this.ws?.close();
    this.ws = undefined;
  }
}
