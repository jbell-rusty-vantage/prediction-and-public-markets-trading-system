import { UserStreamManager } from "./user-stream-manager.js";

const conditionIds = process.argv.slice(2).filter((a) => a !== "--");

if (conditionIds.length === 0) {
  throw new Error("Usage: pnpm dev:user <conditionId> [conditionId...]");
}

const manager = new UserStreamManager();

manager.subscribe(conditionIds);

setInterval(() => {
  console.log("\n--- RECENT USER EVENTS ---");
  console.dir(manager.getRecentEvents(10), { depth: 8 });
}, 1_000);

process.on("SIGINT", () => {
  manager.close();
  process.exit(0);
});
