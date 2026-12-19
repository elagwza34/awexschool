import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const port=Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port>=1024 && port<=65535);
const [first,second,monitor]=Array.from({length:3},()=>new pg.Client({
  host:"127.0.0.1",database:"learning_group_seats",user:"postgres",port,statement_timeout:10000,
}));
const clients=[first,second,monitor];
const group="30000000-0000-4000-8000-000000000002";
const reserve=client=>client.query("select public.request_learning_group_seat($1) as result",[group]);
try {
  await Promise.all(clients.map(c=>c.connect()));
  for(const [i,client] of [first,second].entries()){
    await client.query("begin");
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claim.sub',$1,true)",["10000000-0000-4000-8000-00000000000"+(i+1)]);
  }
  assert.equal((await reserve(first)).rows[0].result,"reserved");
  assert.equal((await reserve(first)).rows[0].result,"reserved");
  const blocked=reserve(second).then(()=>null,e=>e);
  let waiting=false;
  for(let i=0;i<80&&!waiting;i++){
    waiting=(await monitor.query("select $1::int=any(pg_blocking_pids($2)) as waiting",[first.processID,second.processID])).rows[0].waiting;
    if(!waiting) await delay(25);
  }
  assert.ok(waiting,"second seat request must wait for first");
  await first.query("commit");
  const error=await blocked;
  assert.equal(error?.code,"23514");
  assert.equal(error.message,"group_capacity");
  await second.query("rollback");
  assert.equal((await monitor.query("select count(*)::int as n from public.group_join_requests where group_id=$1 and status='reserved'",[group])).rows[0].n,1);
  console.log("Concurrent last seat and repeated request PASS");
} finally {await Promise.allSettled(clients.map(c=>c.end()));}
