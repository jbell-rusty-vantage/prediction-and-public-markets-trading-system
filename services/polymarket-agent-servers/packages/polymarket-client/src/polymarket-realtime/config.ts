import "dotenv/config";

export const env = {
  polymarketApiKey: process.env.POLYMARKET_API_KEY ?? "",
  polymarketApiSecret: process.env.POLYMARKET_API_SECRET ?? "",
  polymarketApiPassphrase: process.env.POLYMARKET_API_PASSPHRASE ?? "",
};

export function assertUserChannelEnv() {
  const missing = Object.entries(env)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length) {
    throw new Error(
      `Missing Polymarket user-channel env vars: ${missing.join(", ")}`,
    );
  }
}
