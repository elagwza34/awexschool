import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { setTimeout as delay } from "node:timers/promises";

const port = Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && port >= 1024 && port <= 65535);
const transfers = process.argv[3] === "transfers";
const cycles = transfers || process.argv[3] === "cycles";
const connection = { host: "127.0.0.1", user: "postgres", database: transfers?"transfer_race":cycles?"reporting024":"editions_fixture", port, statement_timeout: 10000 };
const [a, b, monitor] = Array.from({ length: 3 }, () => new pg.Client(connection));
let [author, approver, recorder, course, session, agreement, entry] = Array.from({length: 7}, () => randomUUID());

async function race(actor, sql, id) {
  for (const client of [a,b]) {
    await client.query("begin");
    await client.query("set local role authenticated");
    if(cycles)await client.query("select set_config('request.jwt.claims','{\"aal\":\"aal2\"}',true)");
    await client.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
  }
  const first = await a.query(sql, [id]);
  const second = b.query(sql, [id]);
  let blocked = false;
  for (let i=0; i<50; i++) {
    const { rows } = await monitor.query("select $1=any(pg_blocking_pids($2)) as blocked", [a.processID, b.processID]);
    if (rows[0].blocked) { blocked=true; break; }
    await delay(20);
  }
  await a.query("commit");
  const retry = await second;
  await b.query("commit");
  assert.ok(blocked, "The second operation must wait for the first transaction");
  return [first.rows[0].result, retry.rows[0].result];
}

try {
  await Promise.all([a.connect(),b.connect(),monitor.connect()]);
  const server = await monitor.query("select current_database() db, host(inet_server_addr()) addr, current_setting('data_directory') path");
  assert.equal(server.rows[0].db,connection.database);
  assert.equal(server.rows[0].addr,"127.0.0.1");
  assert.match(server.rows[0].path,/native-contracts-[a-f0-9]{32}[/\\]pgdata$/);
  if(cycles){
    await a.query(readFileSync(new URL("auto-group-setup.sql",import.meta.url),"utf8"));
    const ids=await a.query("select md5('admin')::uuid creator,md5('reviewer')::uuid approver");
    recorder=ids.rows[0].creator;
    approver=ids.rows[0].approver;
    await a.query(`
      insert into finance.delegations select md5(r)::uuid,md5('c')::uuid,'payouts' from unnest(array['admin','reviewer']) r;
      insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
      values(md5('past')::uuid,md5('teacher')::uuid,'Fixture',now()-interval '3 days',now()-interval '71 hours','completed',md5('group')::uuid);
      insert into finance.agreements(id,teacher,course,mode,fixed_minor,starts_at,created_by)
      values(md5('agreement')::uuid,md5('teacher')::uuid,md5('c')::uuid,'fixed',350,now()-interval '10 days',md5('admin')::uuid);
      insert into finance.agreement_acceptances values(md5('agreement')::uuid,md5('teacher')::uuid,now()-interval '9 days');
      select set_config('request.jwt.claim.sub',md5('admin')::uuid::text,false);
      select finance_set_cycle(md5('c')::uuid,md5('teacher')::uuid,now()-interval '1 day',1,'daily');
    `);
    await a.query(`insert into finance.earnings(id,agreement,teacher,session_id,amount_minor,requested_by,approved_by,approved_at)
      values($1,md5('agreement')::uuid,md5('teacher')::uuid,md5('past')::uuid,350,md5('teacher')::uuid,md5('admin')::uuid,now()-interval '2 days')`,[entry]);
    const [created,retry]=await race(recorder,"select public.finance_prepare_settlement($1,'fixture') result",entry);
    assert.ok(created);
    assert.equal(created,retry);
    await a.query(`
      insert into auth.mfa_factors select md5(r)::uuid,'totp','verified' from unnest(array['teacher','admin','reviewer']) r;
      select set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,false);
      select set_config('request.jwt.claims','{"aal":"aal2"}',false);
      do $$ begin
      assert not has_function_privilege('authenticated','public.bind_destination(uuid,uuid,text,text,text)','execute');
      assert not submit_destination(md5('destination')::uuid,'bank','1234',repeat('x',80));
      assert bind_destination(md5('destination')::uuid,md5('teacher')::uuid,'bank','1234',repeat('x',80));
      assert not submit_destination(md5('destination')::uuid,'wallet','1234',repeat('x',80));
      assert submit_destination(md5('destination')::uuid,'bank','1234',repeat('x',80));
      assert bind_destination(md5('another')::uuid,md5('teacher')::uuid,'bank','1234',repeat('x',80));
      assert not submit_destination(md5('another')::uuid,'bank','1234',repeat('x',80));
      assert not submit_destination(gen_random_uuid(),'bank','1234',repeat('x',80));
      assert not verify_destination(md5('destination')::uuid);
      assert not review_destination(md5('destination')::uuid,true,'self');
      assert destination_history(false)::text not like '%xxxxxxxx%';
      update finance.destinations set submitted=now()-interval '2 minutes';
      perform set_config('request.jwt.claims',jsonb_build_object('aal','aal2','amr',jsonb_build_array(
        jsonb_build_object('method','totp','timestamp',floor(extract(epoch from now())))))::text,true);
      assert verify_destination(md5('destination')::uuid);
      assert not verify_destination(md5('destination')::uuid);
      end $$`);
    const destination=(await a.query("select md5('destination')::uuid id")).rows[0].id;
    assert.deepEqual(await race(recorder,"select public.review_destination($1,true,'checked') result",destination),[true,false]);
    console.log("Concurrent destination review, identity and masked history PASS");
  }else{
  for (const id of [author,approver,recorder]) {
    await a.query("insert into auth.users values($1,'settlement@fixture.test',now())",[id]);
    await a.query("insert into public.profiles values($1,'Fixture','active')",[id]);
    await a.query("insert into public.account_roles values($1,$2)",[id,id===author?"teacher":"admin"]);
  }
  await a.query("insert into public.courses(id,title,status,teacher_id) values($1,'Test','draft',$2)",[course,author]);
  await a.query("insert into finance.delegations values($1,$3,'payouts'),($2,$3,'payouts')",[approver,recorder,course]);
  await a.query("insert into public.class_sessions(id,teacher_id,status) values($1,$2,'completed')",[session,author]);
  await a.query("insert into finance.agreements(id,teacher,course,mode,fixed_minor,starts_at,created_by) values($1,$2,$3,'fixed',350,now(),$4)",[agreement,author,course,approver]);
  await a.query("insert into finance.earnings(id,agreement,teacher,session_id,amount_minor,requested_by,approved_by,approved_at) values($1,$2,$3,$4,350,$5,$6,now())",[entry,agreement,author,session,recorder,approver]);
  }
  const [payout,duplicate] = await race(approver,"select public.finance_approve_payout($1,'fixture approval') result",entry);
  assert.ok(payout);
  assert.equal(duplicate,payout);
  if(cycles){
    await a.query("select set_config('request.jwt.claim.sub',$1,false)",[recorder]);
    const instruction=await a.query("select public.read_instruction($1)->>'suffix' suffix",[payout]);
    assert.equal(instruction.rows[0].suffix,"1234");
    await a.query(`insert into finance.destinations(id,teacher,channel,suffix,sealed,accepted,effective)
      values(gen_random_uuid(),md5('teacher')::uuid,'bank','5678',repeat('z',80),true,clock_timestamp())`);
    assert.equal((await a.query("select public.read_instruction($1)->>'suffix' suffix",[payout])).rows[0].suffix,"1234");
  }
  if (transfers) {
    assert.equal((await monitor.query("select has_function_privilege('authenticated','public.finance_record_payout(uuid,text,text)','execute') as allowed")).rows[0].allowed,false);
    assert.deepEqual(await race(recorder,"select public.record_transfer_evidence($1,'unknown','QA-RACE','Checking provider') result",payout),[true,false]);
    assert.equal((await a.query("select public.read_instruction($1) i",[payout])).rows[0].i,null);
    assert.equal((await a.query("select settled_at from finance.payouts where id=$1",[payout])).rows[0].settled_at,null);
    await a.query("select set_config('request.jwt.claims','{\"aal\":\"aal2\"}',false)");
    await assert.rejects(a.query("select public.record_transfer_evidence($1,'confirmed','QA-RACE','partial',7,'platform',343)",[payout]),{code:"23514"});
    await a.query("begin");
    await a.query("select public.record_transfer_evidence($1,'confirmed','QA-RACE','agreement proof',7,'teacher',343)",[payout]);
    await a.query("rollback");
    assert.deepEqual(await race(recorder,"select public.record_transfer_evidence($1,'confirmed','QA-RACE','fixture receipt',7,'platform',350) result",payout),[true,false]);
    const list=(await a.query("select public.transfer_statement(true) as list")).rows[0].list;
    const row=list.find(item=>item.payout===payout);
    assert.deepEqual([row.gross,row.fee,row.net,row.state,row.suffix],["350","7","350","paid","1234"]);
    console.log("Full payout after reconciliation, fee allocation and independent evidence PASS");
  } else {
    assert.deepEqual(await race(recorder,"select public.finance_record_payout($1,'QA-RACE','fixture receipt') result",payout),[true,false]);
  }
  const {rows} = await monitor.query("select count(*)::int n,sum(amount_minor)::int amount from finance.postings where source=$1 and kind='payout'",[payout]);
  assert.deepEqual(rows,[{n:1,amount:-350}]);
  console.log(cycles?"Concurrent cycle reservation, approval and payout PASS":"Concurrent settlement and payout serialization PASS");
} finally {
  await Promise.allSettled([a.end(),b.end(),monitor.end()]);
}
