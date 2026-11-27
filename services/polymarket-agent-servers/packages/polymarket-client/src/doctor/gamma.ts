import { getConfig, type PolymarketConfig } from "polymarket-config";
import { type CheckResult } from "../core/rate-limiter.js";
import { listMarkets } from "../surfaces/gamma/markets.js";

export async function checkGammaRead(
  config: PolymarketConfig = getConfig(),
): Promise<CheckResult> {
  await listMarkets({ active: true, closed: false, limit: 1 }, config);
  return { ok: true };
}
