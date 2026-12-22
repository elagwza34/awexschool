import pg from "pg";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";

const port=Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port>=1024 && port<=65535);
const clients=Array.from({length:3},()=>new pg.Client({
  host:"127.0.0.1",port,user:"postgres",database:"guardian_move",statement_timeout:12000
}));
const [parent,student,admin]=clients;
async function actor(client,id) {
  await client.query("begin; set local role authenticated");
  await client.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);
}
try{
  await Promise.all(clients.map(c=>c.connect()));
  const {rows:[f]}=await admin.query("select * from public.move_fixture where current_database()='guardian_move' and inet_server_addr()='127.0.0.1'::inet");
  assert.ok(f?.different && f.different!==f.destination && f.previous!==f.destination);
  await actor(parent,f.guardian);
  await actor(student,f.learner);
  const move=async target=>(await parent.query(
    "select public.guardian_academic_request($1,'transfer',jsonb_build_object('item',$2::uuid,'target',$3::uuid),'Family transfer',gen_random_uuid()) ok",
    [f.learner,f.item,target])).rows[0].ok;
  assert.equal(await move(f.different),false);
  assert.equal(await move(f.destination),true);
  const rival=student.query("select public.request_group_change($1,$2,gen_random_uuid(),'Student transfer') ok",[f.item,f.destination]);
  let blocked=false;
  for(let i=0;i<100&&!blocked;i++){
    blocked=(await admin.query("select $1=any(pg_blocking_pids($2)) blocked",[parent.processID,student.processID])).rows[0].blocked;
    if(!blocked)await wait(20);
  }
  assert.ok(blocked);
  await parent.query("commit");
  assert.equal((await rival).rows[0].ok,false);
  await student.query("commit");
  const {rows}=await admin.query("select id,actor from liveschool_internal.operational_requests where resource=$1 and kind='transfer'",[f.item]);
  assert.equal(rows.length,1);
  const {id}=rows[0];
  assert.equal(rows[0].actor,f.guardian);
  const approve=async client=>(await client.query("select public.decide_operation($1,true,'Verified equivalent') ok",[id])).rows[0].ok;
  await actor(parent,f.guardian);
  assert.equal(await approve(parent),false);
  await parent.query("commit");
  await actor(admin,f.reviewer);
  assert.equal(await approve(admin),true);
  assert.equal(await approve(admin),false);
  await admin.query("commit");
  const result=await admin.query(`select
    exists(select from liveschool_internal.transfers where request=$1 and moved is not null and previous_group=$2 and destination=$3) history,
    not exists(select from public.group_members where group_id=$2 and student_id=$4) departed,
    exists(select from public.group_members where group_id=$3 and student_id=$4) joined,
    finance.access_allowed($4,$5,$3) granted,
    not finance.access_allowed($4,$5,$2) revoked,
    (select count(*) from finance.postings where order_id=$6)=$7::bigint unchanged,
    exists(select from public.in_app_notifications where event_key=$1::uuid::text and recipient_id=$8 and event_type='operation_transfer') notified,
    exists(select from public.in_app_notifications where event_key=$1::uuid::text and recipient_id=$4 and event_type='group_allocated') allocated`,
    [id,f.previous,f.destination,f.learner,f.subject,f.item,f.postings,f.guardian]);
  for(const [key,value] of Object.entries(result.rows[0]))assert.equal(value,true,key);
  await actor(parent,f.guardian);
  const submit=async client=>(await client.query("select public.request_transfer_terms($1,$2,'Different teacher and fees',gen_random_uuid()) ok",[f.learner,f.item])).rows[0].ok;
  assert.equal(await submit(parent),true);
  await parent.query("commit");
  await actor(student,f.learner);
  assert.equal(await submit(student),false);
  await student.query("commit");
  const terms=(await admin.query("select request from liveschool_internal.transfer_terms where original_group=$1",[f.destination])).rows[0].request;
  const respond=async (client,cost)=>(await client.query("select public.answer_transfer_terms($1,$2,'Separate booking required') ok",[terms,cost])).rows[0].ok;
  await actor(parent,f.guardian);
  assert.equal(await respond(parent,"No fee"),false);
  await parent.query("commit");
  await actor(admin,f.reviewer);
  assert.equal(await respond(admin,""),false);
  assert.equal(await respond(admin,"Original credit unchanged"),true);
  assert.equal(await respond(admin,"Replay"),false);
  await admin.query("commit");
  const proof=await admin.query(`select
   (select count(*) from finance.postings where order_id=$1)=$2::bigint same_total,
   exists(select from finance.entitlements where order_id=$1 and group_id=$3) same_group,
   exists(select from public.in_app_notifications where recipient_id=$4 and event_key=$5 and event_type='operation_transfer') informed,
   exists(select from liveschool_internal.operational_requests where id=$5::uuid and reviewer=$6 and reviewed is not null and reply like '%Original credit unchanged%') audited`,
   [f.item,f.postings,f.destination,f.guardian,terms,f.reviewer]);
  for(const [key,value] of Object.entries(proof.rows[0]))assert.equal(value,true,key);
  console.log("PASS PA-03-04 concurrent equivalent transfer, enrollment, access, ledger, history and notices. Direct change denied and different terms reviewed separately.");
}finally{
  await Promise.allSettled(clients.map(c=>c.end()));
}
