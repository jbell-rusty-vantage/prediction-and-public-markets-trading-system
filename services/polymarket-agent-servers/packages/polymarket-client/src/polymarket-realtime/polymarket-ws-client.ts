import WebSocket from "ws";
import { EventEmitter } from "node:events";

type PolymarketWsClientOptions = {
  url: string;
  name: string;
  heartbeatMs?: number;
  reconnectMs?: number;
  onOpenSubscribe?: (ws: WebSocket) => void;
};

export class PolymarketWsClient extends EventEmitter {
  private ws?: WebSocket;
  private heartbeat?: NodeJS.Timeout;
  private reconnectTimer?: NodeJS.Timeout;
  private manuallyClosed = false;

  constructor(private readonly options: PolymarketWsClientOptions) {
    super();
  }

  connect() {
    this.manuallyClosed = false;

    this.ws = new WebSocket(this.options.url);

    this.ws.on("open", () => {
      this.emit("open");

      this.options.onOpenSubscribe?.(this.ws!);

      this.heartbeat = setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send("PING");
        }
      }, this.options.heartbeatMs ?? 10_000);
    });

    this.ws.on("message", (data) => {
      const text = data.toString();

      if (text === "PONG") {
        this.emit("pong");
        return;
      }

      try {
        this.emit("message", JSON.parse(text));
      } catch {
        this.emit("message", text);
      }
    });

    this.ws.on("error", (err) => {
      this.emit("error", err);
    });

    this.ws.on("close", (code, reason) => {
      this.emit("close", { code, reason: reason.toString() });
      this.cleanup();

      if (!this.manuallyClosed) {
        this.reconnectTimer = setTimeout(() => {
          this.connect();
        }, this.options.reconnectMs ?? 2_000);
      }
    });
  }

  isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  sendJson(payload: unknown) {
    if (!this.isOpen()) {
      throw new Error(`${this.options.name} socket is not open`);
    }

    this.ws!.send(JSON.stringify(payload));
  }

  close() {
    this.manuallyClosed = true;
    this.cleanup();
    this.ws?.close();
  }

  private cleanup() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.heartbeat = undefined;
    this.reconnectTimer = undefined;
  }
}
