import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const port = Number(process.argv[2]);
assert.ok(process.env.PGPASSWORD && Number.isInteger(port) && port >= 1024 && port <= 65535);
const clients = Array.from({length: 3}, () => new pg.Client({
  host: "127.0.0.1", database: "allocation_race", user: "postgres", port, statement_timeout: 15000,
}));
const [first, second, monitor] = clients;
async function begin(client, actor) {
  await client.query("begin");
  await client.query("set local role authenticated");
  await client.query("select set_config('request.jwt.claim.sub',md5($1)::uuid::text,true)", [actor]);
}
async function approve(client, order) {
  return (await client.query("select public.approve_group_order($1,2,'12:00') as target", [order])).rows[0].target;
}
async function race(a, b) {
  await begin(first, "admin");
  await begin(second, "reviewer");
  const target = await approve(first, a);
  assert.ok(target);
  const waiting = approve(second, b).catch(error => error);
  let blocked = false;
  for (let i = 0; i < 100 && !blocked; i++) {
    blocked = (await monitor.query("select $1::int=any(pg_blocking_pids($2)) as blocked",
      [first.processID,second.processID])).rows[0].blocked;
    if (!blocked) await delay(25);
  }
  assert.ok(blocked, "concurrent approval must wait for the first commit");
  await first.query("commit");
  const alternate = await waiting;
  if (alternate instanceof Error) throw alternate;
  assert.ok(alternate);
  await second.query("commit");
  return [target, alternate];
}
try {
  await Promise.all(clients.map(c => c.connect()));
  const orders = [];
  for (const actor of ["student", "other"]) {
    await begin(first, actor);
    const {rows} = await first.query("select public.finance_place_order(md5('bundle')::uuid,md5($1)::uuid,gen_random_uuid()) as id", [actor]);
    await first.query("commit");
    orders.push(rows[0].id);
    await monitor.query("insert into finance.claims(request_id,order_id,submitted_by,reference_code,state,confirmed_at) values(gen_random_uuid(),$1,md5($2)::uuid,$2,'confirmed',now())",[rows[0].id,actor]);
    await monitor.query("insert into course_enrollments(course_id,requester_id,student_id,status) values(md5('c')::uuid,md5($1)::uuid,md5($1)::uuid,'active')",[actor]);
  }
  const [original, overflow] = await race(...orders);
  assert.notEqual(original, overflow);
  assert.deepEqual(await race(orders[1],orders[1]), [overflow,overflow]);
  const {rows} = await monitor.query(`
    select g.id,g.capacity,g.weekday,
      (select count(*)::int from group_members where group_id=g.id) members,
      (select count(*)::int from chat_threads where group_id=g.id) threads,
      (select count(*)::int from in_app_notifications where event_type='group_allocated' and source_id=g.id) notices,
      (select count(*)::int from finance.group_allocations a join finance.entitlements e using(order_id, group_id)
         join group_members m on m.group_id=e.group_id and m.student_id=e.student
         where a.group_id=g.id and a.accepted_minor=200 and m.enrolled_at is not null) grants
    from learning_groups g where g.id=any($1::uuid[]) order by g.weekday`, [[original,overflow]]);
  assert.deepEqual(rows, [original, overflow].map((id,i)=>({
    id, capacity: i ? 10 : 1, weekday: i+1, members: 1, threads: 1, notices: 2, grants: 1,
  })));
  console.log("Concurrent paid approval, last seat, overflow and idempotent replay PASS");
} finally {
  await Promise.allSettled(clients.map(c => c.end()));
}
