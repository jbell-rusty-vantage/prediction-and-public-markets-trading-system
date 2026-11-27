import { RtdsStreamManager } from "./rtds-stream-manager.js";

const manager = new RtdsStreamManager();

const mode = process.argv[2];

switch (mode) {
  case "crypto":
    manager.subscribeCryptoBinance(["btcusdt", "ethusdt", "solusdt"]);
    break;

  case "chainlink":
    manager.subscribeCryptoChainlink("btc/usd");
    break;

  case "equity":
    manager.subscribeEquityPrice(process.argv[3] ?? "AAPL");
    break;

  case "commodity":
    manager.subscribeEquityPrice(process.argv[3] ?? "WTI");
    break;

  case "comments":
    manager.subscribeComments("comment_created");
    break;

  default:
    throw new Error(
      "Usage: pnpm dev:rtds <crypto|chainlink|equity|commodity|comments> [symbol]",
    );
}

setInterval(() => {
  console.log("\n--- RTDS EVENTS ---");
  console.dir(manager.getRecentEvents(10), { depth: 8 });

  console.log("\n--- LATEST PRICES ---");
  console.dir(manager.getLatestPrices(), { depth: 8 });
}, 1_000);

process.on("SIGINT", () => {
  manager.close();
  process.exit(0);
});
