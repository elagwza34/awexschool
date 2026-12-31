import pg from "pg";
import assert from "node:assert/strict";
const port=Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port>=1024 && port<=65535);
const clients=Array.from({length:2},()=>new pg.Client({
 host:"127.0.0.1",port,user:"postgres",database:"public_teacher_intake",statement_timeout:10000
}));
const [a,b]=clients;
try{
 await Promise.all(clients.map(c=>c.connect()));
 const admin=crypto.randomUUID(),owner=crypto.randomUUID(),id=crypto.randomUUID();
 const guard=await a.query("select 1 from public.qa_notice where false");
 assert.equal(guard.rowCount,0);
 await a.query("insert into auth.users(id,email,email_confirmed_at) values($1,'race-admin@example.test',now()),($2,'race-owner@example.test',now())",[admin,owner]);
 await a.query("insert into public.profiles(user_id,display_name,status) values($1,'Admin','active'),($2,'Owner QA','active') on conflict(user_id) do update set status='active'",[admin,owner]);
 await a.query("insert into public.account_roles values($1,'admin'),($2,'student') on conflict do nothing",[admin,owner]);
 await a.query("insert into public.teacher_applications(id,email,full_name,subject_id,details,requester_id) values($1,'race@example.test','QA applicant','math','{}',$2)",[id,owner]);
 await a.query("insert into public.teacher_intake_records(kind,reference,actor,details,files) values('application',$1,$2,'{}',$3)",[id,owner,{cv:{body:"test",ext:"pdf"}}]);
 for(const c of clients)await c.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
 for(const sql of ["select public.save_teacher_review($1,0,'accepted','',0)","select public.review_teacher_file($1,'cv',0,'approved','')",
   "select public.review_teacher_target($1,false,'phone',0,'changes','confirm phone','')"]){
  await a.query("begin");
  await a.query(sql,[id]);
  const pending=assert.rejects(b.query(sql,[id]),sql.includes("review_teacher_target")?/stale_correction/:/stale_review/);
  const lock=await a.query("select pg_sleep(0.15),pg_blocking_pids($1) blockers",[b.processID]);
  await a.query("commit");
  await pending;
  assert.ok(lock.rows[0].blockers.includes(a.processID));
 }
 const result=await a.query("select count(*)::integer n from liveschool_internal.evidence_events where application=$1",[id]);
 assert.equal(result.rows[0].n,1);
 const targets=await a.query("select count(*)::int n from liveschool_internal.teacher_corrections where ref=$1",[id]);
 assert.equal(targets.rows[0].n,1);
 console.log("Concurrent field correction PASS");
 console.log("Concurrent preliminary approval and file decision PASS");
}finally{await Promise.all(clients.map(c=>c.end()))}
