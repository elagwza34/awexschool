import assert from "node:assert/strict";
import pg from "pg";

const port=Number(process.argv[2]);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
assert.match(process.env.PGPASSWORD??"",/^[0-9a-f]{32}$/);
const clients=Array.from({length:3},()=>new pg.Client({
  host:"127.0.0.1",database:"family_race",user:"postgres",port,statement_timeout:12000,
}));
const [a,b,monitor]=clients;
const run=async(c,sql,params=[])=>(await c.query(sql,params)).rows[0].result;
const as=async(c,id)=>{
  await c.query("select set_config('request.jwt.claim.sub',md5($1)::uuid::text,false)",[id]);
  await c.query("set role authenticated");
};
async function race(sql,id){
  await a.query("begin");
  const first=await run(a,sql,[id]);
  const pending=run(b,sql,[id]);
  for(let i=0;i<100;i++){
    if(await run(monitor,"select $1=any(pg_blocking_pids($2)) result",[a.processID,b.processID]))break;
    await monitor.query("select pg_sleep(0.02)");
  }
  const blocked=await run(monitor,"select $1=any(pg_blocking_pids($2)) result",[a.processID,b.processID]);
  await a.query("commit");
  const next=await pending;
  assert.ok(blocked&&first&&!next);
}
try{
  await Promise.all(clients.map(c=>c.connect()));
  for(const c of clients)assert.ok(await run(c,"select inet_server_addr()='127.0.0.1' and current_database()='family_race' result"));
  await as(a,"parent");
  const id=await run(a,"select public.request_family_link('parent',null) result");
  assert.ok(id);
  await as(a,"other");
  await as(b,"other");
  await race("select public.request_family_link('join',$1) result",id);
  await as(a,"admin");
  await as(b,"reviewer");
  await race("select public.review_family_link($1,true,'QA verified',true) result",id);
  assert.ok(await run(monitor,"select count(*)=1 result from guardian_links where guardian_id=md5('parent')::uuid and student_id=md5('other')::uuid"));
  assert.ok(await run(monitor,"select decision and reviewer=md5('admin')::uuid result from liveschool_internal.family_requests where id=$1",[id]));
  console.log("PASS SA-39 concurrent join and review serialized with one new relationship");
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
}
