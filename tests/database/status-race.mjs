import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const port = Number(process.argv[2]);
assert.ok(port >= 1024 && port <= 65535 && process.env.PGPASSWORD);
const options = { host:"127.0.0.1", port, user:"postgres", database:"status_checks", statement_timeout:10000 };
const a = new pg.Client(options);
const b = new pg.Client(options);
const actor = randomUUID(), target = randomUUID();
try {
  await Promise.all([a.connect(), b.connect()]);
  for (const [id, role] of [[actor,"admin"], [target,"student"]]) {
    await a.query("insert into auth.users(id,email) values($1,$2)", [id,id+"@example.test"]);
    await a.query("insert into public.profiles(user_id) values($1)", [id]);
    await a.query("insert into public.account_roles values($1,$2)", [id,role]);
  }
  const begin = async (db, action) => (await db.query(
    "select public.transition_account($1,$2,$3,$4,'begin') as result",
    [actor,target,randomUUID(),action])).rows[0].result;
  await a.query("begin");
  assert.equal(await begin(a,"deactivate"),"pending");
  const contender = begin(b,"reactivate");
  let waiting = false;
  for (let i=0;i<100 && !waiting;i++) {
    waiting = (await a.query("select pg_backend_pid()=any(pg_blocking_pids($1)) as blocked",[b.processID])).rows[0].blocked;
  }
  await a.query("commit");
  assert.equal(await contender,"busy");
  assert.ok(waiting);
  assert.equal((await a.query("select status from public.profiles where user_id=$1",[target])).rows[0].status,"disabled");
  console.log("PASS concurrent disable and reactivation");
} finally { await Promise.all([a.end(),b.end()]); }
