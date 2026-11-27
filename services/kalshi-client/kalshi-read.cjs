'use strict';
// READ-ONLY Kalshi helper with named options. Imports only market/portfolio/order *read*
// methods; there is no create/amend/cancel/transfer call in this file. Run:
//   node --env-file=.env kalshi-read.cjs <command> [args] [--flag value]
// Commands: balance | positions | orders | fills | markets | market <ticker> | orderbook <ticker> | series <ticker> | help
const { Configuration, MarketApi, PortfolioApi, OrdersApi } = require('kalshi-typescript');

const BASE = 'https://external-api.kalshi.com/trade-api/v2';
const { KALSHI_API_KEY_ID: apiKey, KALSHI_PRIVATE_KEY_PATH: privateKeyPath } = process.env;

function parse(argv) {
  const pos = []; const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { flags[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true'; }
    else pos.push(argv[i]);
  }
  return { pos, flags };
}
const num = v => (v === undefined ? undefined : Number(v));

async function main() {
  const { pos, flags } = parse(process.argv.slice(2));
  const [cmd, arg] = pos;
  if (!cmd || cmd === 'help') {
    console.log('commands: balance | positions | orders | fills | markets | market <ticker> | orderbook <ticker> | series <ticker>\nflags: --ticker --event --series --status --limit --cursor --depth --order-id --exchange-index');
    return;
  }
  if (!apiKey || !privateKeyPath) throw new Error('Set KALSHI_API_KEY_ID and KALSHI_PRIVATE_KEY_PATH (use node --env-file=.env).');
  const cfg = new Configuration({ apiKey, privateKeyPath, basePath: BASE });
  const market = new MarketApi(cfg), portfolio = new PortfolioApi(cfg), orders = new OrdersApi(cfg);
  const ex = num(flags['exchange-index']); const limit = num(flags.limit);
  let res;
  switch (cmd) {
    case 'balance': res = await portfolio.getBalance(undefined, ex); break;
    case 'positions': res = await portfolio.getPositions(flags.cursor, limit ?? 100, undefined, undefined, flags.ticker, flags.event, undefined, ex); break;
    case 'orders': res = await orders.getOrders(flags.ticker, flags.event, undefined, undefined, flags.status, limit ?? 100, flags.cursor, undefined, ex); break;
    case 'fills': res = await portfolio.getFills(flags.ticker, flags['order-id'], undefined, undefined, limit ?? 100, flags.cursor, undefined, ex); break;
    case 'markets': res = await market.getMarkets(limit ?? 20, flags.cursor, flags.event, flags.series, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, flags.status); break;
    case 'market': if (!arg) throw new Error('market <ticker>'); res = await market.getMarket(arg); break;
    case 'orderbook': if (!arg) throw new Error('orderbook <ticker>'); res = await market.getMarketOrderbook(arg, num(flags.depth)); break;
    case 'series': if (!arg) throw new Error('series <ticker>'); res = await market.getSeries(arg); break;
    default: throw new Error(`unknown command: ${cmd}`);
  }
  console.log(JSON.stringify(res.data, null, 2));
}
main().catch(e => { console.error('kalshi-read failed:', e.response?.status ?? e.code ?? e.message); process.exitCode = 1; });
