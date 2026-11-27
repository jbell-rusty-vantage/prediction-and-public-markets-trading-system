import { SportsStreamManager } from "./sports-stream-manager.js";

const manager = new SportsStreamManager();
manager.connect();

setInterval(() => {
  console.log("\n--- RECENT SPORTS EVENTS ---");
  console.dir(manager.getRecentEvents(10), { depth: 8 });

  console.log("\n--- LATEST BY GAME ---");
  console.dir(manager.getLatestGames(), { depth: 8 });
}, 1_000);

process.on("SIGINT", () => {
  manager.close();
  process.exit(0);
});
