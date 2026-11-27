const fs=require('node:fs');
const {Configuration,PortfolioApi,OrdersApi,MarketApi}=require('kalshi-typescript');
const cfg=new Configuration({apiKey:process.env.KALSHI_API_KEY_ID,privateKeyPath:process.env.KALSHI_PRIVATE_KEY_PATH,basePath:'https://external-api.kalshi.com/trade-api/v2'});
const p=new PortfolioApi(cfg),o=new OrdersApi(cfg),m=new MarketApi(cfg);
const accept=(obj,keys)=>Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));
async function read(fn){for(let i=0;i<4;i++){try{return (await fn()).data}catch(e){if(e.response?.status!==429||i===3)throw e;await new Promise(r=>setTimeout(r,3500*(i+1)))}}}
(async()=>{
 const ledger=JSON.parse(fs.readFileSync('.private-evidence/ledger.json')); const a=ledger.attempts; const mask=id=>'id_'+require('node:crypto').createHmac('sha256',ledger.salt).update(id).digest('hex').slice(0,20);
 const t=a[0].ticker;const out={market:t,orders:[],settlements:[],positions:[]};
 for(const [i,v] of a.entries()){
 if(!v.order_id)continue;
 const order=(await read(()=>o.getOrder(v.order_id,{params:{exchange_index:v.exchange_index,market_ticker:v.ticker}}))).order;
 const fills=(await read(()=>p.getFills(v.ticker,v.order_id,undefined,undefined,1000,undefined,undefined,v.exchange_index))).fills;
 const ids=new Set();out.orders.push({alias:'Order-'+(i+1),trial:v.partial?('seek partial fill then '+v.partial):v.fillTest?'immediate execution':'original size acceptance',planned_expiry_utc:v.request.expiration_time?new Date(v.request.expiration_time*1000).toISOString():null,...accept(order,['ticker','status','initial_count_fp','fill_count_fp','remaining_count_fp','yes_price_dollars','maker_fees_dollars','taker_fees_dollars','maker_fill_cost_dollars','taker_fill_cost_dollars','created_time','last_update_time']),fills:fills.filter(f=>!ids.has(f.fill_id)&&ids.add(f.fill_id)).map((f,j)=>({alias:'Fill-'+(i+1)+'-'+(j+1),aliasFieldsMatch:f.fill_id===f.trade_id,...accept(f,['count_fp','yes_price_dollars','fee_cost','is_taker','created_time'])}))});}
 for(const ticker of new Set(a.map(v=>v.ticker))){
 const q=(await read(()=>p.getPositions(undefined,100,undefined,undefined,ticker,undefined,undefined,2))).market_positions;
 out.positions.push(...q.map(v=>accept(v,['ticker','position_fp','fees_paid_dollars'])));
 const st=(await read(()=>p.getSettlements(100,undefined,ticker,undefined,undefined,undefined,undefined,{params:{exchange_index:2}}))).settlements;
 out.settlements.push(...st.map(v=>accept(v,['ticker','market_result','yes_count_fp','yes_total_cost_dollars','fee_cost','revenue','settled_time'])));}
  out.writeReceipts=[];
 for(const f of fs.readdirSync('.private-evidence').filter(n=>n.endsWith('.jsonl'))){
  for(const line of fs.readFileSync('.private-evidence/'+f,'utf8').trim().split('\n').filter(Boolean)){
   const e=JSON.parse(line);if(!['create_response','cancel'].includes(e.label))continue;
   const i=a.findIndex(v=>v.order_id&&mask(v.order_id)===e.data.order_id);if(i<0)continue;
   out.writeReceipts.push({order:'Order-'+(i+1),utc:e.utc,operation:e.label,http:e.http_status,...accept(e.data,['fill_count','remaining_count','reduced_by','average_fill_price','average_fee_paid'])});
  }
 }
 out.cash=(await read(()=>p.getBalance())).balance_dollars;out.observed=new Date().toISOString();
 fs.writeFileSync('ROSS-EVIDENCE-2026-11-25.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out));
})().catch(e=>{console.error('signed snapshot failed',e.response?.status??e.code??'unknown');process.exitCode=1});
