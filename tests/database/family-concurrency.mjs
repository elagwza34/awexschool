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
async function race(sql,id,repeatable=false){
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
  assert.ok(blocked&&first);
  if(repeatable) assert.equal(next,first);
  else assert.ok(!next);
  return first;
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
  await monitor.query(`
    insert into auth.users values(md5('second-parent')::uuid,'second-parent@fixture.test',now());
    insert into public.profiles values(md5('second-parent')::uuid,'Second guardian','active');
    insert into public.account_roles values(md5('second-parent')::uuid,'parent');
  `);
  await as(a,"second-parent");
  await as(b,"second-parent");
  const intake=await race("select public.submit_family_intake($1,'relative',false) result","student@fixture.test",true);
  const summary="select public.guardian_day_summary(md5('student')::uuid) result";
  assert.equal(await run(a,summary),null);
  await as(a,"admin");
  await as(b,"reviewer");
  await race("select public.approve_family_intake($1,md5('student')::uuid,'Reviewed',true) result",intake);
  await as(a,"second-parent");
  await as(b,"parent");
  assert.ok(await run(a,summary));
  assert.ok(await run(b,summary));
  assert.equal(await run(b,"select count(*) result from public.family_intake_details() where request=$1",[intake]),"0");
  await as(monitor,"admin");
  const revision=()=>run(monitor,"select revision result from public.family_access_directory() where guardian=md5('second-parent')::uuid and student=md5('student')::uuid");
  const update="select public.review_guardian_access(md5('second-parent')::uuid,md5('student')::uuid,$1,$2,'QA authorization') result";
  assert.ok(await run(b,"select public.family_requests()::text not like '%Second guardian%' and public.family_requests()::text not like '%'||md5('second-parent')::uuid::text||'%' result"));
  assert.ok(await run(a,"select public.family_requests()::text not like '%'||md5('parent')::uuid::text||'%' result"));
  const original=await revision();
  assert.equal(await run(a,update,[["academic"],original]),false);
  assert.equal(await run(a,"select count(*) result from public.family_access_directory()"),"0");
  assert.ok(await run(monitor,update,[["finance"],original]));
  assert.equal(await run(monitor,update,[["academic"],original]),false);
  assert.equal(await run(a,summary),null);
  assert.ok(await run(b,summary));
  assert.ok(await run(monitor,update,[[],await revision()]));
  assert.equal(await run(a,summary),null);
  assert.ok(await run(monitor,update,[["academic"],await revision()]));
  assert.ok(await run(a,summary));
  await monitor.query("reset role");
  assert.ok(await run(monitor,"select count(*)=3 result from liveschool_internal.guardian_access_history where guardian=md5('second-parent')::uuid"));
  console.log("PASS two live sessions, admin scope changes, stale revision, suspension, restore, audit");
  const removal=await run(a,"select public.request_family_link('remove_student',md5('student')::uuid) result");
  await as(b,"admin");
  assert.ok(await run(b,"select public.review_family_link($1,true,'Verified removal',true) result",[removal]));
  assert.equal(await run(a,summary),null);
  await as(b,"parent");
  assert.ok(await run(b,summary));
  console.log("PASS concurrent direct intake, single approval and independent two-parent revocation");
  const registration=await run(b,"select public.submit_family_intake('race-child@fixture.test','parent',true) result");
  assert.ok(registration);
  await as(a,"admin");
  await as(b,"reviewer");
  await race("select public.clear_student_registration($1,'reviewed',true) result",registration,true);
  assert.ok(await run(monitor,"select count(*)=1 result from liveschool_internal.student_clearances where request=$1",[registration]));
  await monitor.query(`
    insert into auth.users(id,email,created_at,email_confirmed_at) values(md5('race-child')::uuid,'race-child@fixture.test',clock_timestamp(),clock_timestamp());
    insert into public.profiles values(md5('race-child')::uuid,'New student','active');
    insert into public.account_roles values(md5('race-child')::uuid,'student');
  `);
  await race("select public.review_verified_intake($1,'reviewed',array['academic']) result",registration);
  assert.ok(await run(monitor,"select count(*)=1 result from liveschool_internal.guardian_access_history where student=md5('race-child')::uuid"));
  console.log("PASS concurrent identity clearance and independent student activation yield one scoped link");
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
}
