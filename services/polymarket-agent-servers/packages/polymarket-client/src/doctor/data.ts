import { getConfig, type PolymarketConfig } from "polymarket-config";
import { type ErrorEnvelope, type HealthReport } from "polymarket-schemas";
import { normalizePolymarketError } from "../core/errors.js";
import { type CheckResult } from "../core/rate-limiter.js";
import { dataGet } from "../surfaces/data/http.js";

type DoctorCheck = { name: string; ok: boolean; message?: string };

async function captureDataCheck(
  name: string,
  check: () => Promise<string | undefined>,
  errors: ErrorEnvelope[],
): Promise<DoctorCheck> {
  try {
    const message = await check();
    return { name, ok: true, message };
  } catch (error) {
    const normalized = normalizePolymarketError(error);
    errors.push(normalized);
    return { name, ok: false, message: normalized.message };
  }
}

export async function checkDataRead(
  config: PolymarketConfig = getConfig(),
): Promise<CheckResult> {
  await dataGet<unknown>(config, "/");
  return { ok: true };
}

export async function checkDataReadDetailed(
  config: PolymarketConfig = getConfig(),
): Promise<HealthReport["data"]> {
  const errors: ErrorEnvelope[] = [];
  const checks: DoctorCheck[] = [];

  checks.push(
    await captureDataCheck(
      "get Data API health",
      async () => {
        const result = await dataGet<unknown>(config, "/");
        return `response_type=${Array.isArray(result) ? "array" : typeof result}`;
      },
      errors,
    ),
  );

  return {
    ok: checks.every((check) => check.ok),
    checks,
    errors,
  };
}
