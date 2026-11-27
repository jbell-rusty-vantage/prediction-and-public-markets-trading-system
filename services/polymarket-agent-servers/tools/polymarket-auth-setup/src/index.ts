import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ClobClient, type Chain } from "@polymarket/clob-client-v2";
import { getConfig } from "polymarket-config";
import { createWalletClient, getAddress, http, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

type RawApiCreds = {
  key?: unknown;
  apiKey?: unknown;
  secret?: unknown;
  passphrase?: unknown;
};

type ApiCreds = {
  key: string;
  secret: string;
  passphrase: string;
};

type L2Check =
  | { ok: true; method: string; resultCount?: number }
  | { ok: false; method: string; message: string };

type FunderResolution = {
  configuredFunderAddress: string;
  effectiveFunderAddress: string;
  source: "POLYMARKET_FUNDER_ADDRESS" | "POLYMARKET_PROXY_ADDRESS" | "POLYMARKET_FUNDER" | "signer";
};

function workspaceRoot(): string {
  return resolve(fileURLToPath(import.meta.url), "..", "..", "..", "..");
}

function readNonce(): number | undefined {
  const raw = process.env.POLYMARKET_API_KEY_NONCE?.trim();
  if (!raw) {
    return undefined;
  }

  const nonce = Number(raw);
  if (!Number.isInteger(nonce) || nonce < 0) {
    throw new Error("POLYMARKET_API_KEY_NONCE must be a non-negative integer.");
  }

  return nonce;
}

function readSignatureType(): number {
  const raw = process.env.POLYMARKET_SIGNATURE_TYPE?.trim();
  if (!raw) {
    return 2;
  }

  const signatureType = Number(raw);
  if (![0, 1, 2].includes(signatureType)) {
    throw new Error("POLYMARKET_SIGNATURE_TYPE must be 0, 1, or 2.");
  }

  return signatureType;
}

function normalizeCreds(rawCreds: RawApiCreds): ApiCreds {
  const key = typeof rawCreds.key === "string" ? rawCreds.key : rawCreds.apiKey;
  const { secret, passphrase } = rawCreds;

  if (
    typeof key !== "string" ||
    typeof secret !== "string" ||
    typeof passphrase !== "string"
  ) {
    throw new Error("Polymarket returned API credentials in an unexpected shape.");
  }

  return { key, secret, passphrase };
}

function safeErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readAddressEnv(name: string): string {
  const value = process.env[name]?.trim() ?? "";
  if (!value) {
    return "";
  }
  if (!isAddress(value)) {
    throw new Error(`${name} must be a valid EVM address when set.`);
  }
  return getAddress(value);
}

function resolveFunderAddress(
  configuredFunderAddress: string,
  signerAddress: string,
  signatureType: number,
): FunderResolution {
  if (configuredFunderAddress) {
    const value = getAddress(configuredFunderAddress);
    return {
      configuredFunderAddress: value,
      effectiveFunderAddress: value,
      source: "POLYMARKET_FUNDER_ADDRESS",
    };
  }

  if (signatureType === 0) {
    return {
      configuredFunderAddress: "",
      effectiveFunderAddress: signerAddress,
      source: "signer",
    };
  }

  for (const source of ["POLYMARKET_PROXY_ADDRESS", "POLYMARKET_FUNDER"] as const) {
    const value = readAddressEnv(source);
    if (value) {
      return {
        configuredFunderAddress: value,
        effectiveFunderAddress: value,
        source,
      };
    }
  }

  throw new Error(
    [
      "POLYMARKET_FUNDER_ADDRESS is required when POLYMARKET_SIGNATURE_TYPE is 1 or 2.",
      "Set it to the Polymarket proxy/Gnosis Safe address that holds funds.",
    ].join(" "),
  );
}

async function withoutSdkRequestLogging<T>(operation: () => Promise<T>): Promise<T> {
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].startsWith("[CLOB Client] request error")
    ) {
      return;
    }

    originalConsoleError(...args);
  };

  try {
    return await operation();
  } finally {
    console.error = originalConsoleError;
  }
}

async function deriveCredentials(client: ClobClient, nonce: number | undefined): Promise<ApiCreds> {
  const authClient = client as unknown as {
    createApiKey: (nonce?: number) => Promise<RawApiCreds>;
    deriveApiKey: (nonce?: number) => Promise<RawApiCreds>;
  };

  try {
    return normalizeCreds(
      await withoutSdkRequestLogging(() => authClient.deriveApiKey(nonce)),
    );
  } catch (deriveError) {
    try {
      return normalizeCreds(
        await withoutSdkRequestLogging(() => authClient.createApiKey(nonce)),
      );
    } catch (createError) {
      throw new Error(
        [
          "Could not derive or create Polymarket API credentials.",
          `deriveApiKey: ${safeErrorMessage(deriveError)}`,
          `createApiKey: ${safeErrorMessage(createError)}`,
        ].join(" "),
      );
    }
  }
}

async function runAuthenticatedReadCheck(client: ClobClient): Promise<L2Check> {
  const authClient = client as unknown as {
    getApiKeys?: () => Promise<unknown>;
    getOpenOrders?: (params?: unknown, onlyFirstPage?: boolean) => Promise<unknown[]>;
  };

  if (authClient.getApiKeys) {
    try {
      const result = await withoutSdkRequestLogging(() => authClient.getApiKeys!());
      const resultCount = Array.isArray(result) ? result.length : undefined;
      return { ok: true, method: "getApiKeys", resultCount };
    } catch (error) {
      return { ok: false, method: "getApiKeys", message: safeErrorMessage(error) };
    }
  }

  if (authClient.getOpenOrders) {
    try {
      const result = await withoutSdkRequestLogging(() =>
        authClient.getOpenOrders!(undefined, true),
      );
      return { ok: true, method: "getOpenOrders", resultCount: result.length };
    } catch (error) {
      return { ok: false, method: "getOpenOrders", message: safeErrorMessage(error) };
    }
  }

  return {
    ok: false,
    method: "none",
    message: "Installed CLOB client does not expose a known authenticated read method.",
  };
}

function envSnippet(creds: ApiCreds, funderAddress: string, signatureType: number): string {
  return [
    "# Generated by pnpm polymarket:auth. Do not commit this file.",
    `POLYMARKET_API_KEY=${creds.key}`,
    `POLYMARKET_API_SECRET=${creds.secret}`,
    `POLYMARKET_API_PASSPHRASE=${creds.passphrase}`,
    `POLYMARKET_SIGNATURE_TYPE=${signatureType}`,
    funderAddress ? `POLYMARKET_FUNDER_ADDRESS=${funderAddress}` : "",
    "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

async function main(): Promise<void> {
  const config = getConfig();
  const nonce = readNonce();
  const signatureType = readSignatureType();
  const rpcUrl = process.env.POLYMARKET_RPC_URL?.trim() || "https://polygon-rpc.com";

  if (!config.privateKey) {
    throw new Error("Set POLYMARKET_PRIVATE_KEY in .env before running auth setup.");
  }

  const account = privateKeyToAccount(config.privateKey);
  const signer = createWalletClient({ account, transport: http(rpcUrl) });
  const signerAddress = getAddress(account.address);
  const configuredFunderAddress = config.funderAddress.trim();

  if (configuredFunderAddress && !isAddress(configuredFunderAddress)) {
    throw new Error("POLYMARKET_FUNDER_ADDRESS must be a valid EVM address when set.");
  }
  const funder = resolveFunderAddress(configuredFunderAddress, signerAddress, signatureType);

  const l1Client = new ClobClient({
    host: config.clobBaseUrl,
    chain: config.chainId as Chain,
    signer,
    retryOnError: false,
    throwOnError: true,
  });

  const creds = await deriveCredentials(l1Client, nonce);

  const l2Client = new ClobClient({
    host: config.clobBaseUrl,
    chain: config.chainId as Chain,
    signer,
    creds,
    signatureType,
    funderAddress: funder.configuredFunderAddress || undefined,
    retryOnError: false,
    throwOnError: true,
  });

  const l2Check = await runAuthenticatedReadCheck(l2Client);

  const outputDir = resolve(process.env.POLYMARKET_AUTH_OUTPUT_DIR ?? join(workspaceRoot(), ".polymarket-auth"));
  const jsonPath = join(outputDir, "credentials.json");
  const envPath = join(outputDir, "polymarket-l2.env");

  const payload = {
    generatedAt: new Date().toISOString(),
    clobBaseUrl: config.clobBaseUrl,
    chainId: config.chainId,
    rpcUrl,
    signerAddress,
    funderAddress: funder.configuredFunderAddress || null,
    effectiveFunderAddress: funder.effectiveFunderAddress,
    funderAddressSource: funder.source,
    signatureType,
    nonce: nonce ?? null,
    credentials: creds,
    l2Check,
  };

  await mkdir(dirname(jsonPath), { recursive: true });
  await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  await writeFile(envPath, envSnippet(creds, funder.configuredFunderAddress, signatureType), { mode: 0o600 });
  await Promise.all([chmod(jsonPath, 0o600), chmod(envPath, 0o600)]);

  process.stdout.write(
    [
      "Polymarket auth setup complete.",
      `Credentials JSON: ${jsonPath}`,
      `Env snippet: ${envPath}`,
      `Signer: ${signerAddress}`,
      `L2 check: ${l2Check.ok ? `ok via ${l2Check.method}` : `not verified (${l2Check.method})`}`,
      "",
    ].join("\n"),
  );

  if (!l2Check.ok) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  process.stderr.write(`${safeErrorMessage(error)}\n`);
  process.exitCode = 1;
});
