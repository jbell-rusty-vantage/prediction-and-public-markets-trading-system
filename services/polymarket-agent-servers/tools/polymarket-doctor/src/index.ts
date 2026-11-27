import { runPolymarketDoctor } from "polymarket-client";
import { getConfig } from "polymarket-config";

async function main(): Promise<void> {
  const report = await runPolymarketDoctor(getConfig());
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
