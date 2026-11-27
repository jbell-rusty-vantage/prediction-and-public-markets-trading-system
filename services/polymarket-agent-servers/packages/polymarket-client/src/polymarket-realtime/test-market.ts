import { MarketStreamManager } from "./market-stream-manager.js";

const assetIds = process.argv.slice(2).filter((a) => a !== "--");

if (assetIds.length === 0) {
  throw new Error("Usage: pnpm dev:market <assetId> [assetId...]");
}

const manager = new MarketStreamManager();

manager.subscribe(assetIds);

setInterval(() => {
  const snapshot = manager.getSnapshot(assetIds);
  const events = manager.getRecentEvents(5);

  console.log("\n--- MARKET SNAPSHOT ---");
  console.dir(snapshot, { depth: 5 });

  console.log("\n--- RECENT EVENTS ---");
  console.dir(events, { depth: 5 });
}, 1_000);

process.on("SIGINT", () => {
  manager.close();
  process.exit(0);
});
