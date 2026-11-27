const { Configuration, PortfolioApi } = require("kalshi-typescript");
const { KALSHI_API_KEY_ID: apiKey, KALSHI_PRIVATE_KEY_PATH: privateKeyPath } = process.env;
if (!apiKey || !privateKeyPath) {
  console.error("Set KALSHI_API_KEY_ID and KALSHI_PRIVATE_KEY_PATH first.");
  process.exit(1);
}
const config = new Configuration({ apiKey, privateKeyPath, basePath: "https://external-api.kalshi.com/trade-api/v2" });
new PortfolioApi(config).getBalance()
  .then(({ data }) => console.log(data))
  .catch(error => { console.error("Balance request failed:", error.response?.status ?? error.code ?? "check configuration"); process.exitCode = 1; });
