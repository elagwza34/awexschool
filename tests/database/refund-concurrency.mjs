import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const port = Number(process.argv[2]);
const collection = process.argv[3] === "collection";
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port >= 1024 && port <= 65535);
const clients = Array.from({ length: 3 }, () => new pg.Client({
  host: "127.0.0.1", database: collection ? "collection_race" : "refund_race", user: "postgres", port, statement_timeout: 15000,
}));
const [first, second, monitor] = clients;
async function begin(client, actor) {
  await client.query("begin");
  await client.query("set local role authenticated");
  await client.query("select set_config('request.jwt.claim.sub',md5($1)::uuid::text,true)", [actor]);
}

async function verifyWait(query) {
  const result = second.query(query).catch(error => error);
  let blocked = false;
  for (let i = 0; i < 100 && !blocked; i++) {
    blocked = (await monitor.query("select $1::int=any(pg_blocking_pids($2)) as blocked",
      [first.processID,second.processID])).rows[0].blocked;
    if (!blocked) await delay(25);
  }
  assert.ok(blocked);
  await first.query("commit");
  return result;
}

async function verifyCollection() {
  await monitor.query(`
    insert into finance.delegations
    select md5('reviewer')::uuid,course,'review' from finance.orders where course<>md5('c')::uuid
  `);
  await begin(first,"student");
  await begin(second,"student");
  const method = (await monitor.query("select id from finance.methods where label='Fixture'")).rows[0].id;
  const submit = {
    text:"select finance_submit_payment(first_paid_item,$1,'CONCURRENT',md5('same request')::uuid) as id from booking_payment_summary() limit 1",
    values:[method]
  };
  const id=(await first.query(submit)).rows[0].id;
  assert.equal((await verifyWait(submit)).rows[0].id,id);
  await second.query("commit");
  await begin(first,"reviewer");
  await first.query("select finance_review_payment($1,'Verified')",[id]);
  await first.query("commit");
  await begin(first,"admin");
  await begin(second,"admin");
  const settle={text:"select finance_settle_payment($1,true,300,'Verified') as ok",values:[id]};
  assert.equal((await first.query(settle)).rows[0].ok,true);
  assert.equal((await verifyWait(settle)).rows[0].ok,false);
  await second.query("commit");
  const totals=await monitor.query("select count(*)::int as entries,sum(amount_minor)::int as amount from finance.postings where kind='collection'");
  assert.deepEqual(totals.rows,[{entries:2,amount:300}]);
  const {booking,slots}= (await monitor.query(`
    select booking,jsonb_object_agg(order_id,'{}'::jsonb) slots from finance.booking_items group by booking
  `)).rows[0];
  const approve={text:"select review_paid_booking($1,$2) as ok",values:[booking,slots]};
  await begin(first,"admin");
  await begin(second,"reviewer");
  assert.equal((await first.query(approve)).rows[0].ok,true);
  assert.equal((await verifyWait(approve)).rows[0].ok,true);
  await second.query("commit");
  const counts=await monitor.query(`
    select (select count(*)::int from finance.group_allocations) seats,
           (select count(*)::int from finance.entitlements) rights
  `);
  assert.deepEqual(counts.rows,[{seats:2,rights:2}]);
  console.log("Concurrent administrator booking replay, no duplicate seats or entitlements PASS");
  console.log("Concurrent receipt replay and settlement across two subjects PASS");
}

async function verifyRefund() {
  await monitor.query(`
    insert into finance.delegations values(md5('admin')::uuid,md5('c')::uuid,'refunds'),
      (md5('reviewer')::uuid,md5('c')::uuid,'refunds');
    select set_config('request.jwt.claim.sub',md5('student')::uuid::text,false);
    insert into finance.claims(id,request_id,order_id,submitted_by,reference_code,state,confirmed_at)
    values(md5('receipt')::uuid,gen_random_uuid(),finance_place_order(md5('bundle')::uuid,md5('student')::uuid,gen_random_uuid()),
      md5('student')::uuid,'Paid','confirmed',now())`);
  const request = "select finance_request_refund(md5('receipt')::uuid,150,gen_random_uuid(),'Return') as id";
  await begin(first,"student");
  await begin(second,"student");
  const {id} = (await first.query(request)).rows[0];
  const failure = await verifyWait(request);
  assert.equal(failure.code,"22023");
  await second.query("rollback");
  await begin(first,"admin");
  await first.query("select finance_approve_refund($1,'Reviewed')",[id]);
  await first.query("commit");
  const settle = {text:"select finance_settle_refund($1,'REF-01','Verified') as settled",values:[id]};
  await begin(first,"reviewer");
  await begin(second,"reviewer");
  assert.equal((await first.query(settle)).rows[0].settled,true);
  assert.equal((await verifyWait(settle)).rows[0].settled,false);
  await second.query("commit");
  assert.equal((await monitor.query("select sum(amount_minor)::int as total from finance.postings where source=$1 and kind='refund'",[id])).rows[0].total,-150);
  console.log("Concurrent refund reservation and single settlement posting PASS");
}

try {
  await Promise.all(clients.map(c => c.connect()));
  if (collection) await verifyCollection();
  else await verifyRefund();
} finally {
  await Promise.allSettled(clients.map(client => client.end()));
}
