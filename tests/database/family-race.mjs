import pg from "pg";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";

const port=Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port>=1024 && port<=65535);
const clients=Array.from({length:4},()=>new pg.Client({
  host:"127.0.0.1",port,user:"postgres",database:"stage_race",statement_timeout:12000
}));
const [a,b,watch,learner]=clients;
try{
  await Promise.all(clients.map(c=>c.connect()));
  const {rows:[row]}=await watch.query("select f.*,o.student from public.race_fixture f join finance.orders o on o.id=f.item where current_database()='stage_race' and inet_server_addr()='127.0.0.1'::inet");
  assert.ok(row&&row.parent_id!==row.peer);
  for(const [client,id] of [[a,row.parent_id],[b,row.peer],[learner,row.student]]){
    await client.query("begin;set local role authenticated");
    await client.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);
  }
  const pay=(client,ref)=>client.query("select public.pay_stage($1,1,$2,$3,gen_random_uuid())",[row.item,row.method,ref]);
  await pay(a,"PAYER-A");
  const collision=pay(b,"PAYER-B").then(()=>null,e=>e.code);
  const learnerCollision=pay(learner,"LEARNER").then(()=>null,e=>e.code);
  let blocked=false;
  for(let i=0;i<80&&!blocked;i++){
    blocked=(await watch.query("select cardinality(pg_blocking_pids($1))>0 and cardinality(pg_blocking_pids($2))>0 blocked",[b.processID,learner.processID])).rows[0].blocked;
    if(!blocked)await wait(20);
  }
  assert.ok(blocked);
  await a.query("commit");
  assert.equal(await collision,"23505");
  assert.equal(await learnerCollision,"23505");
  await learner.query("rollback");
  await b.query("rollback");
  const {rows}=await watch.query("select submitted_by from finance.claims where order_id=$1",[row.item]);
  assert.deepEqual(rows,[{submitted_by:row.parent_id}]);
  console.log("PASS learner and two authorized parents, serialized installment, one payer and one claim");
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
}
