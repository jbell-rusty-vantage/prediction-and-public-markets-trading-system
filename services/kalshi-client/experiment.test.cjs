const test=require('node:test');
const assert=require('node:assert/strict');
const {model,reserve,redact,pages}=require('./experiment.cjs');
test('rounding uses shared accumulator and fee nonnegativity',()=>{
 const result=model(Array.from({length:3},()=>({quantity:'0.01',price:'0.4',rate:'0'})),'0.01');
 assert.deepEqual(result.rows.map(r=>r.net_fee),['0.006000','0.006000','0.006000']);
 assert.equal(result.residual,'0.018000');
 assert.equal(model([{quantity:'100',price:'0.4',rate:'0.07'}],'0.01').fee_total,'1.680000');
});
test('budget never exceeds $10 and unresolved writes block',()=>{
 const l={reserved_micros:0,attempts:[]};reserve(l,{client_order_id:'a'});
 assert.throws(()=>reserve(l,{}),/Unresolved/);l.attempts[0].terminal=true;l.reserved_micros=9990000;
 assert.throws(()=>reserve(l,{}),/budget/);assert.equal(l.reserved_micros,9990000);
});
test('evidence strips credentials and consistently aliases IDs',()=>{
 const r=redact({order_id:'secret',apiKey:'key',headers:{authorization:'key'},fills:[{order_id:'secret'}]},'salt');
 assert.equal(r.order_id,r.fills[0].order_id);assert.ok(!JSON.stringify(r).includes('secret'));assert.equal(r.headers,undefined);
});
test('pagination follows all cursors and rejects loops',async()=>{
 assert.deepEqual(await pages(async c=>({data:{fills:c?[2]:[1],cursor:c?'':'next'}}),'fills'),[1,2]);
 await assert.rejects(pages(async()=>({data:{fills:[],cursor:'same'}}),'fills'),/Repeated/);
});
test('fee analysis deduplicates reported IDs and evaluates both grids',()=>{
 const {analyze}=require('./analyze-fees.cjs');
 const f={fill_id:'one',quantity:'0.01',price:'0.4',rate:'0.07',fee_cost:'0.006000'};
 const result=analyze({fills:[f,f]});
 assert.equal(result.distinct_fills,1);assert.equal(result.reported_fee_total,'0.006000');
 assert.equal(result.scenarios.length,2);assert.equal(result.scenarios[1].per_fill_matches_reported,true);
 assert.equal(result.scenarios[0].per_fill.rows[0].trade_fee,'0.000168');
});

test('all live trial modes reserve their maximum independently of recovered cash',()=>{
 const l={reserved_micros:0,attempts:[]};
 for(const a of [{},{fillTest:true},{partial:'expire'},{partial:'cancel'},{partial:'expire',depth:true},{partial:'cancel',depth:true}]){
   reserve(l,a);l.attempts.at(-1).terminal=true;
 }
 assert.equal(l.reserved_micros,8400000);assert.throws(()=>reserve(l,{partial:'cancel',depth:true}),/budget/);
});
test('model reproduces observed 59-cent taker fee with direct-member precision',()=>{
 const r=model([{quantity:'1.00',price:'0.5900',rate:'0.07'}],'0.0001');
 assert.equal(r.fee_total,'0.017000');assert.equal(r.residual,'0.000067');
});
