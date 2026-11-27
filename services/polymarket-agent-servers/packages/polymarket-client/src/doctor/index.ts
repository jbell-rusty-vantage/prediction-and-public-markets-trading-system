import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  type ErrorEnvelope,
  type HealthReport,
  type Market,
} from "polymarket-schemas";
import { PolymarketApiError, normalizePolymarketError } from "../core/errors.js";
import { type CheckResult } from "../core/rate-limiter.js";
import {
  getClobMarketInfo,
  getFeeRate,
  getLastTradePrice,
  getMidpointPrice,
  getOrderBook,
  getPricesHistory,
  getServerTime,
  getSpread,
  getTickSize,
} from "../surfaces/clob/public-market-data.js";
import { getEventBySlug, listEvents } from "../surfaces/gamma/events.js";
import { getMarketBySlug, listMarkets } from "../surfaces/gamma/markets.js";
import { searchPolymarket } from "../surfaces/gamma/search.js";
import { checkClobAuth } from "./clob-auth.js";
import { checkDataReadDetailed } from "./data.js";

type DoctorCheck = { name: string; ok: boolean; message?: string };

async function captureCheck(
  name: string,
  check: () => Promise<CheckResult>,
  errors: string[],
): Promise<CheckResult> {
  try {
    return await check();
  } catch (error) {
    errors.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { ok: false };
  }
}

async function captureGammaCheck(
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

async function captureClobPublicCheck(
  name: string,
  check: () => Promise<string | undefined>,
  errors: ErrorEnvelope[],
): Promise<DoctorCheck> {
  return captureGammaCheck(name, check, errors);
}

export async function checkGammaReadDetailed(
  config: PolymarketConfig = getConfig(),
): Promise<HealthReport["gamma"]> {
  let eventSlug: string | undefined;
  let marketSlug: string | undefined;

  const errors: ErrorEnvelope[] = [];
  const checks = [];

  checks.push(
    await captureGammaCheck(
      "list active events",
      async () => {
        const events = await listEvents(
          { active: true, closed: false, limit: 1 },
          config,
        );
        eventSlug = events[0]?.slug;
        return eventSlug
          ? `found event ${eventSlug}`
          : "no active events returned";
      },
      errors,
    ),
  );

  checks.push(
    await captureGammaCheck(
      "get event by slug",
      async () => {
        if (!eventSlug) {
          throw new PolymarketApiError({
            message:
              "Cannot get event by slug because list_events returned no slug.",
            type: "upstream_error",
            retryable: true,
            details: { dependency: "list active events" },
          });
        }

        await getEventBySlug({ slug: eventSlug }, config);
        return `resolved event ${eventSlug}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureGammaCheck(
      "list active markets",
      async () => {
        const markets = await listMarkets(
          { active: true, closed: false, limit: 1 },
          config,
        );
        marketSlug = markets[0]?.slug;
        return marketSlug
          ? `found market ${marketSlug}`
          : "no active markets returned";
      },
      errors,
    ),
  );

  checks.push(
    await captureGammaCheck(
      "get market by slug",
      async () => {
        if (!marketSlug) {
          throw new PolymarketApiError({
            message:
              "Cannot get market by slug because list_markets returned no slug.",
            type: "upstream_error",
            retryable: true,
            details: { dependency: "list active markets" },
          });
        }

        await getMarketBySlug({ slug: marketSlug }, config);
        return `resolved market ${marketSlug}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureGammaCheck(
      "search broad query",
      async () => {
        const result = await searchPolymarket(
          { q: "bitcoin", limit_per_type: 1, limit: 5 },
          config,
        );
        return `events=${result.events.length} markets=${result.markets.length}`;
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

function pickSampleMarket(
  markets: Market[],
):
  | { market: Market; conditionId: string; tokenId: string; tokenIds: string[] }
  | undefined {
  for (const market of markets) {
    const conditionId = market.conditionId;
    const tokenIds = market.tokenIds.filter((tokenId) => tokenId.length > 0);
    if (conditionId && tokenIds.length > 0) {
      return { market, conditionId, tokenId: tokenIds[0]!, tokenIds };
    }
  }

  return undefined;
}

export async function checkClobPublicDetailed(
  config: PolymarketConfig = getConfig(),
): Promise<HealthReport["clobPublic"]> {
  const errors: ErrorEnvelope[] = [];
  const checks: DoctorCheck[] = [];
  let sample = pickSampleMarket(
    await listMarkets({ active: true, closed: false, limit: 20 }, config),
  );

  if (!sample) {
    errors.push({
      type: "upstream_error",
      message:
        "Could not find an active Gamma market with CLOB token ids and condition id.",
      retryable: true,
      details: { dependency: "list_markets" },
    });

    return {
      ok: false,
      sample: {},
      checks,
      errors,
    };
  }

  const sampleInfo = {
    market_id: sample.market.id,
    market_slug: sample.market.slug,
    condition_id: sample.conditionId,
    token_id: sample.tokenId,
    token_ids: sample.tokenIds,
  };

  checks.push(
    await captureClobPublicCheck(
      "get server time",
      async () => {
        const result = await getServerTime({}, config);
        return `timestamp=${result.timestamp}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get CLOB market info",
      async () => {
        const result = await getClobMarketInfo(
          { condition_id: sample.conditionId },
          config,
        );
        return `tokens=${result.tokens.length} tick=${result.minimum_tick_size ?? "unknown"}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get order book",
      async () => {
        const result = await getOrderBook({ token_id: sample.tokenId }, config);
        return `bids=${result.bids.length} asks=${result.asks.length}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get midpoint price",
      async () => {
        const result = await getMidpointPrice(
          { token_id: sample.tokenId },
          config,
        );
        return `midpoint=${result.midpoint ?? "missing"}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get spread",
      async () => {
        const result = await getSpread({ token_id: sample.tokenId }, config);
        return `spread=${result.spread ?? "missing"}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get last trade price",
      async () => {
        const result = await getLastTradePrice(
          { token_id: sample.tokenId },
          config,
        );
        return `price=${result.price ?? "missing"}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get prices history",
      async () => {
        const result = await getPricesHistory(
          { market: sample.tokenId, interval: "1h" },
          config,
        );
        return `points=${result.length}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get fee rate",
      async () => {
        const result = await getFeeRate({ token_id: sample.tokenId }, config);
        return `base_fee=${result.base_fee}`;
      },
      errors,
    ),
  );

  checks.push(
    await captureClobPublicCheck(
      "get tick size",
      async () => {
        const result = await getTickSize({ token_id: sample.tokenId }, config);
        return `minimum_tick_size=${result.minimum_tick_size}`;
      },
      errors,
    ),
  );

  return {
    ok: checks.every((check) => check.ok),
    sample: sampleInfo,
    checks,
    errors,
  };
}

export async function runPolymarketDoctor(
  config: PolymarketConfig = getConfig(),
): Promise<HealthReport> {
  const errors: string[] = [];

  const [gamma, clobPublic, data, clobAuth] = await Promise.all([
    checkGammaReadDetailed(config),
    checkClobPublicDetailed(config),
    checkDataReadDetailed(config),
    checkClobAuth(config).catch((error) => {
      errors.push(
        `clobAuth: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        ok: false,
        status: "api_failure" as const,
        message:
          error instanceof Error ? error.message : "Authenticated CLOB check failed.",
        observed_at: new Date().toISOString(),
      };
    }),
  ]);

  return {
    gamma,
    clobPublic,
    data,
    clobAuth,
    executionMode: config.executionMode,
    errors,
  };
}
