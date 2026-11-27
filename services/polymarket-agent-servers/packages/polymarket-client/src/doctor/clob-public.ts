import { getConfig, type PolymarketConfig } from "polymarket-config";
import { type CheckResult } from "../core/rate-limiter.js";
import { getServerTime } from "../surfaces/clob/public-market-data.js";

export async function checkClobPublic(
  config: PolymarketConfig = getConfig(),
): Promise<CheckResult> {
  await getServerTime({}, config);
  return { ok: true };
}
