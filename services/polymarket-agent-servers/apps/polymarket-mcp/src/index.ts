import { startPolymarketMcpHttpServer } from "./server/http.js";

startPolymarketMcpHttpServer().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
