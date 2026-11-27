'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const BASE = 'https://external-api.kalshi.com/trade-api/v2';
const DIR = path.join(__dirname, '.private-evidence');
const MICRO = 1000000n;
function decimal(s) {
  if (!/^\d+(\.\d{1,6})?$/.test(String(s))) throw new Error('Invalid positive decimal');
  const [a,b=''] = String(s).split('.'); return BigInt(a)*MICRO + BigInt(b.padEnd(6,'0'));
}
const dollars = n => `${n/MICRO}.${String(n%MICRO).padStart(6,'0')}`;
const ceil = (a,b) => (a+b-1n)/b;
function model(rows, precision) {
  const grid = decimal(precision); let residual=0n, total=0n;
  const output = rows.map(r => {
    const q=decimal(r.quantity), p=decimal(r.price), rate=decimal(r.rate);
    const fee=ceil(rate*q*p*(MICRO-p), MICRO**3n);
    const principal=q*p/MICRO;
    const rounding=ceil(principal+fee,grid)*grid-principal-fee;
    residual+=rounding;
    const rebate=(residual/grid < (fee+rounding)/grid ? residual/grid : (fee+rounding)/grid)*grid;
    residual-=rebate; const net=fee+rounding-rebate; total+=net;
    return {trade_fee:dollars(fee),rounding_fee:dollars(rounding),rebate:dollars(rebate),net_fee:dollars(net),residual:dollars(residual)};
  });
  return {rows:output,fee_total:dollars(total),residual:dollars(residual)};
}
const FIELDS = new Set(('series market markets orders order fills balance portfolio_value updated_ts ticker event_ticker title status open_time close_time expiration_time expiration_ts rules_primary rules_secondary price_level_structure price_ranges start end step fee_type fee_multiplier exchange_index orderbook orderbook_fp yes no yes_dollars no_dollars order_id client_order_id fill_id trade_id side action count count_fp initial_count_fp fill_count_fp remaining_count_fp fill_count remaining_count price yes_price_dollars no_price_dollars fee_cost is_taker created_time last_update_time ts ts_ms maker_fees_dollars taker_fees_dollars maker_fill_cost_dollars taker_fill_cost_dollars average_fill_price average_fee_paid reduced_by time_in_force post_only self_trade_prevention_type cancel_order_on_pause').split(' '));
function redact(value, salt, key='') {
  if (value === null || value === undefined) return value;
  if (/_id$/.test(key)) return 'id_'+crypto.createHmac('sha256',salt).update(String(value)).digest('hex').slice(0,20);
  if (Array.isArray(value)) return value.map(v=>redact(v,salt));
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k])=>FIELDS.has(k)).map(([k,v])=>[k,redact(v,salt,k)]));
  return value;
}
function reserve(ledger, attempt) {
  if (ledger.attempts.some(a=>!a.terminal)) throw new Error('Unresolved attempt: reconcile before any new write');
  if (!Number.isSafeInteger(ledger.reserved_micros) || ledger.reserved_micros<0 || ledger.reserved_micros+(attempt.depth?3500000:attempt.partial?190000:attempt.fillTest?990000:30000)>10000000) throw new Error('Cumulative $10 budget exhausted or invalid');
  ledger.reserved_micros+=(attempt.depth?3500000:attempt.partial?190000:attempt.fillTest?990000:30000); ledger.attempts.push({...attempt,reserved_micros:attempt.depth?3500000:attempt.partial?190000:attempt.fillTest?990000:30000,terminal:false});
}
async function pages(fetchPage, key) {
  let cursor; const seen=new Set(), result=[];
  do { const {data}=await fetchPage(cursor); result.push(...data[key]); cursor=data.cursor;
    if(cursor && seen.has(cursor)) throw new Error('Repeated pagination cursor'); if(cursor) seen.add(cursor);
  } while(cursor);
  return result;
}
async function run(args=process.argv.slice(2)) {
  const depth=args.includes('--depth'); const partial=args.includes('--partial-expire')?'expire':args.includes('--partial-cancel')?'cancel':null; const fillTest=args.includes('--fill-test'); const allowed=new Set(['--live','--reconcile','--fill-test','--partial-expire','--partial-cancel','--depth']);
  if(depth && !partial)throw Error('Depth sampling requires a partial mode'); if(args.some(a=>!allowed.has(a))) throw new Error('Usage: experiment.cjs [--live] [--reconcile]');
  const live=args.includes('--live'), reconcile=args.includes('--reconcile');
  fs.mkdirSync(DIR,{recursive:true,mode:0o700});
  const lock=path.join(DIR,'run.lock'); const lockFd=fs.openSync(lock,'wx',0o600);
  try {
    const stateFile=path.join(DIR,'ledger.json');
    let ledger=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):{version:1,reserved_micros:0,salt:crypto.randomBytes(32).toString('hex'),attempts:[]};
    function save() { const tmp=stateFile+'.tmp'; const fd=fs.openSync(tmp,'w',0o600); try {fs.writeFileSync(fd,JSON.stringify(ledger,null,2));fs.fsyncSync(fd);}finally{fs.closeSync(fd);} fs.renameSync(tmp,stateFile); }
    if(!fs.existsSync(stateFile)) save();
    const logFile=path.join(DIR,`${Date.now()}-${crypto.randomUUID()}.jsonl`);
    function log(label,data,status=200) {fs.appendFileSync(logFile,JSON.stringify({utc:new Date().toISOString(),environment:'production',label,http_status:status,data:redact(data,ledger.salt)})+'\n',{mode:0o600});}
    const {Configuration,MarketApi,OrdersApi,PortfolioApi}=require('kalshi-typescript');
    if(!process.env.KALSHI_API_KEY_ID || !process.env.KALSHI_PRIVATE_KEY_PATH) throw new Error('Missing credential environment variables');
    const config=new Configuration({apiKey:process.env.KALSHI_API_KEY_ID,privateKeyPath:process.env.KALSHI_PRIVATE_KEY_PATH,basePath:BASE,baseOptions:{timeout:15000}});
    const market=new MarketApi(config), orders=new OrdersApi(config), portfolio=new PortfolioApi(config);
    async function read(label,fn) {await new Promise(r=>setTimeout(r,650));const r=await fn();log(label,r.data,r.status);return r.data;}
    async function inspect(a, cancel) {
      const all=await pages(c=>orders.getOrders(a.ticker,undefined,undefined,undefined,undefined,1000,c,undefined,a.exchange_index),'orders');
      let order=all.find(o=>o.client_order_id===a.client_order_id || o.order_id===a.order_id);
      log('reconcile_orders',{orders:all});
      if(!order) {save(); return false;}
      a.order_id=order.order_id;save();
      if(cancel && !['canceled','executed'].includes(order.status)) {
        if(a.cancel_attempted) throw new Error('Cancellation already attempted; only read reconciliation is allowed');
        a.cancel_attempted=true;save();
        await read('cancel',()=>orders.cancelOrderV2(a.order_id,undefined,a.exchange_index,a.ticker));
      }
      order=(await read('get_order',()=>orders.getOrder(a.order_id,{params:{exchange_index:a.exchange_index,market_ticker:a.ticker}}))).order;
      const fills=await pages(c=>portfolio.getFills(a.ticker,a.order_id,undefined,undefined,1000,c,undefined,a.exchange_index),'fills');
      log('fills',{fills}); await read('balance_after',()=>portfolio.getBalance(undefined,a.exchange_index));
      a.terminal=['canceled','executed'].includes(order.status); a.observed_through=new Date().toISOString(); save();return a.terminal;
    }
    if(reconcile) {for(const a of ledger.attempts.filter(a=>!a.terminal)) await inspect(a,live && !a.terminal);console.log('Reconciliation saved; unresolved attempts continue to block new writes.');return;}
    const series=(await read('series',()=>market.getSeries('KXBTC15M'))).series;
    const markets=await pages(c=>market.getMarkets(1000,c,undefined,'KXBTC15M',undefined,undefined,undefined,undefined,undefined,Math.floor(Date.now()/1000),undefined,undefined,'open'),'markets');
    log('discovery',{markets});
    const m=markets.filter(x=>x.ticker.startsWith('KXBTC15M-') && Date.parse(x.open_time)<=Date.now() && Date.parse(x.close_time)>Date.now()+120000).sort((a,b)=>Date.parse(a.close_time)-Date.parse(b.close_time))[0];
    if(!m) throw new Error('No open KXBTC15M market with two minutes remaining');
    const index=m.exchange_index ?? series.exchange_index;
    if(!Number.isInteger(index)||index<0) throw new Error('Unknown exchange index');
    const balance=await read('balance_before',()=>portfolio.getBalance(undefined,index));
    await read('book_before',()=>market.getMarketOrderbook(m.ticker));
    const existing=await pages(c=>orders.getOrders(undefined,undefined,undefined,undefined,undefined,1000,c,undefined,index),'orders');
    log('existing_orders',{orders:existing});
    const fills=await pages(c=>portfolio.getFills(undefined,undefined,undefined,undefined,1000,c,undefined,index),'fills');log('existing_fills',{fills});
    if(!live) {console.log(`Read-only evidence saved. Market ${m.ticker}; exchange ${index}. Account precision unknown. No writes sent.`);return;}
    if(!partial && !fillTest && existing.some(o=>o.ticker.startsWith('KXBTC15M-') && o.initial_count_fp==='0.01')) throw new Error('Existing original 0.01 record found; reuse evidence instead of trading');
    if(existing.some(o=>o.status==='resting')) throw new Error('Existing resting order: isolate account activity first');
    if(series.fee_type!=='quadratic'||series.fee_multiplier!==1) throw new Error('Unsupported current fee settings');
    if(!Number.isFinite(balance.balance)||balance.balance<3) throw new Error('Correct-index balance cannot cover $0.03 reservation');
    if(fillTest && ledger.attempts.some(a=>a.fillTest)) throw new Error('Fill trial already recorded'); if(fillTest && balance.balance<99) throw new Error('Fill trial requires 99 cents'); const price=fillTest?'0.9500':'0.0100',p=decimal(price);
    if(!(m.price_ranges||[]).some(r=>decimal(r.step)>0n && p>=decimal(r.start) && p<decimal(r.end) && (p-decimal(r.start))%decimal(r.step)===0n)) throw new Error('One-cent price not verified on current tick grid');
    const request={ticker:m.ticker,client_order_id:'ross-'+crypto.randomUUID(),side:'bid',count:'0.01',price,time_in_force:'good_till_canceled',expiration_time:Math.floor(Date.now()/1000)+30,post_only:true,self_trade_prevention_type:'taker_at_cross',cancel_order_on_pause:true,exchange_index:index};
    if(fillTest){request.count='1.00';request.post_only=false;request.time_in_force='immediate_or_cancel';delete request.expiration_time;} if(partial){
        if(ledger.attempts.some(a=>a.partial===partial && Boolean(a.depth)===depth))throw Error('Trial already submitted');
        if(balance.balance<(depth?350:19))throw Error('Partial trial requires 19 cents');
        let found=false;
        for(let i=0;i<60 && Date.parse(m.close_time)>Date.now()+45000;i++){
          const book=(await market.getMarketOrderbook(m.ticker)).data.orderbook_fp;
          const level=book.no_dollars.at(-1);
          if(level){const px=MICRO-decimal(level[0]),size=decimal(level[1]);
            if(size>0n && ((size+(depth?250000n:10000n))*px/MICRO)<=(depth?3200000n:165000n)){
              request.count=dollars(size+(depth?250000n:10000n)).slice(0,-4);request.price=dollars(px).slice(0,-2);request.post_only=false;request.expiration_time=Math.floor(Date.now()/1000)+15;found=true;break;
            }}
          await new Promise(r=>setTimeout(r,1250));
        }
        if(!found){
          const book=(await market.getMarketOrderbook(m.ticker)).data.orderbook_fp;
          const top=book.yes_dollars.at(-1);
          if(!top)throw Error('No resting bid to reference');
          request.price=top[0]; request.count=depth?dollars((3200000n*MICRO/decimal(top[0])/10000n)*10000n).slice(0,-4):'0.15'; request.post_only=true;
          request.expiration_time=Math.floor(Date.now()/1000)+45;
        }
      }
      reserve(ledger,{depth,partial,fillTest,client_order_id:request.client_order_id,ticker:m.ticker,exchange_index:index,request,created_at:new Date().toISOString()});save();
    const a=ledger.attempts.at(-1);log('create_request',request);
    try {const r=await orders.createOrderV2(request); log('create_response',r.data,r.status);a.order_id=r.data.order_id;save();
      // Cancel the accepted ID immediately: asynchronous order reads may not see it yet.
      if(partial==='expire') await new Promise(r=>setTimeout(r,Math.max(0,request.expiration_time*1000-Date.now()+2000))); if(partial==='cancel' && request.post_only) await new Promise(r=>setTimeout(r,18000)); if(partial!=='expire' && decimal(r.data.remaining_count)>0n) {a.cancel_attempted=true;save();await read('cancel',()=>orders.cancelOrderV2(a.order_id,undefined,index,m.ticker));}
      await inspect(a,false);
    } catch(e) {
      // Never retry a write or release its reservation, even on an apparent rejection.
      const body=e.response?.data?.error;
      const clean=s=>String(s??'').replaceAll(process.env.KALSHI_API_KEY_ID,'[redacted]').replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,'[id]');
      fs.appendFileSync(logFile,JSON.stringify({utc:new Date().toISOString(),label:'write_or_reconciliation_error',http_status:e.response?.status??null,code:clean(body?.code),reason:clean(body?.message),ambiguous:true})+'\n');
      save(); throw new Error('Stopped without retry; reservation retained. Run read-only --reconcile; inspect private evidence.');
    }
    console.log('Tiny acceptance attempt and cancellation capture saved. Run --reconcile until terminal; reservations never recycled.');
  } finally {fs.closeSync(lockFd);fs.unlinkSync(lock);}
}
module.exports={decimal,dollars,model,reserve,redact,pages,run};
if(require.main===module) run().catch(e=>{console.error(e.response?'Read failed; HTTP '+(e.response.status??'unknown'):e.message);process.exitCode=1;});
