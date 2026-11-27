'use strict';
// Offline input: execution-ordered buys only, one order, known rates.
// {fills:[{fill_id,quantity,price,rate,fee_cost}],terminal_status,observed_through}
const fs=require('node:fs');
const {decimal,dollars,model}=require('./experiment.cjs');
function analyze(input) {
 const seen=new Set();
 const fills=input.fills.filter(f=>{if(!f.fill_id)throw new Error('Missing fill ID');if(seen.has(f.fill_id))return false;seen.add(f.fill_id);return true;});
 const grouped=[];
 for(const f of fills) {const last=grouped.at(-1);if(last && last.price===f.price && last.rate===f.rate)last.quantity=dollars(decimal(last.quantity)+decimal(f.quantity));else grouped.push({...f});}
 const reported=fills.every(f=>f.fee_cost!==undefined)?fills.reduce((s,f)=>s+decimal(f.fee_cost),0n):null;
 return {terminal_status:input.terminal_status??'unknown',observed_through:input.observed_through??null,distinct_fills:fills.length,reported_fee_total:reported===null?null:dollars(reported),scenarios:['0.0001','0.01'].map(precision=>{
   const per_fill=model(fills,precision),combined_adjacent_same_price=model(grouped,precision);
   return {precision,per_fill,combined_adjacent_same_price,distinguishing_totals:per_fill.fee_total!==combined_adjacent_same_price.fee_total,per_fill_matches_reported:reported===null?null:per_fill.fee_total===dollars(reported)};
 }),limitations:['Input must describe one buy order in execution order with verified maker/taker rates.','Combining adjacent same-price same-rate rows is a hypothesis, not an internal matching trace.','Residuals are model outputs, not refunds. Reconcile balances, settlement and later statements separately.','Counterparty ownership and the other account precision policy remain unobserved.']};
}
module.exports={analyze};
if(require.main===module) {try {console.log(JSON.stringify(analyze(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
