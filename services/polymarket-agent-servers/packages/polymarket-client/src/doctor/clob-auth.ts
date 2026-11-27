import { getConfig, type PolymarketConfig } from "polymarket-config";
import { type ClobAuthStatus } from "polymarket-schemas";
import { validateAuth } from "../surfaces/clob/account.js";
import { getBuilderTrades } from "../surfaces/clob/builder.js";

function builderAttributionStatus(config: PolymarketConfig): Pick<
  ClobAuthStatus,
  "has_builder_code" | "builder_code_fingerprint"
> {
  return {
    has_builder_code: config.hasBuilderCode,
    builder_code_fingerprint: config.hasBuilderCode
      ? `${config.builderCode.slice(0, 8)}...${config.builderCode.slice(-8)}`
      : undefined,
  };
}

export async function checkClobAuth(
  config: PolymarketConfig = getConfig(),
): Promise<ClobAuthStatus> {
  const authStatus = await validateAuth({}, config);
  const checks: Array<{ name: string; ok: boolean; message?: string; sample_count?: number }> = [
    {
      name: "builder_code_present",
      ok: config.hasBuilderCode,
      message: config.hasBuilderCode ? "POLYMARKET_BUILDER_CODE is configured." : "POLYMARKET_BUILDER_CODE is not configured; builder attribution reads are skipped.",
    },
  ];

  if (config.hasBuilderCode && config.hasApiCredentials) {
    try {
      const page = await getBuilderTrades({}, config);
      checks.push({
        name: "builder_trades_reachable",
        ok: true,
        sample_count: page.trades.length,
        message: "Builder trades endpoint is reachable.",
      });
    } catch (error) {
      checks.push({
        name: "builder_trades_reachable",
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    ...authStatus,
    ...builderAttributionStatus(config),
    checks: [...(Array.isArray(authStatus.checks) ? authStatus.checks : []), ...checks],
  };
}
