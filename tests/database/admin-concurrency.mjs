import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

// Only the disposable native fixture runner supplies these credentials.
const port = Number(process.argv[2]);
assert.ok(port >= 1024 && port <= 65535 && process.env.PGPASSWORD);
const options = { host: "127.0.0.1", port, user: "postgres", database: "account_lifecycle", statement_timeout: 10000 };
const a = new pg.Client(options);
const b = new pg.Client(options);
const first = randomUUID();
let second = randomUUID();
try {
  await Promise.all([a.connect(), b.connect()]);
  const baseline = process.argv[3] === "baseline";
  if (!baseline) {
    const admins = await a.query("select user_id from public.account_roles where role_code='admin'");
    assert.equal(admins.rowCount, 1);
    second = admins.rows[0].user_id;
  }
  for (const id of baseline ? [first, second] : [first]) {
    await a.query("insert into auth.users(id) values ($1)", [id]);
    await a.query("insert into public.profiles(user_id) values ($1)", [id]);
    await a.query("insert into public.account_roles values ($1,'admin')", [id]);
  }
  const remove = "delete from public.account_roles where user_id=$1";
  await a.query("begin");
  await a.query(remove, [first]);
  const waiting = b.query(remove, [second]).then(() => "accepted", e => e.code);
  for (let i = 0; i < 100; i++) {
    const result = await a.query("select pg_backend_pid() = any(pg_blocking_pids($1)) as waiting", [b.processID]);
    if (result.rows[0].waiting) break;
    assert.ok(i < 99, "second session never waited for first");
    await delay(20);
  }
  await a.query("commit");
  assert.equal(await waiting, "23514");
  console.log("Concurrent demotions serialized PASS");
  const change = "update public.account_roles set role_code='student' where user_id=$1";
  if (baseline) {
    await a.query("begin");
    assert.equal((await a.query(change, [second])).rowCount, 1);
    assert.equal((await a.query("select count(*)::int n from public.account_roles where role_code='admin'")).rows[0].n, 0);
    await a.query("rollback");
    console.log("Baseline reproduced zero admins after role update");
    await a.query("begin");
    await a.query("update public.profiles set status='pending' where user_id=$1", [second]);
    assert.equal((await a.query("select count(*)::int n from public.profiles where status='active' and user_id=$1", [second])).rows[0].n, 0);
    await a.query("rollback");
    console.log("Baseline reproduced loss of active status via pending");

  } else {
    for (const sql of [
      "update public.profiles set status='pending' where user_id=$1",
      "update public.profiles set status='disabled' where user_id=$1",
      "delete from public.profiles where user_id=$1",
      "update public.account_roles set user_id='" + first + "' where user_id=$1",
    ]) await assert.rejects(a.query(sql, [second]), { code: "23514" });
    await assert.rejects(a.query(change, [second]), { code: "23514" });
    await assert.rejects(a.query("delete from auth.users where id=$1", [second]), { code: "23514" });
    await a.query("insert into public.account_roles values ($1,'admin')", [first]);
    await a.query("begin isolation level repeatable read");
    await assert.rejects(a.query(change, [second]), { code: "40001" });
    await a.query("rollback");
    await a.query("update auth.users set banned_until=now()+interval '1 hour' where id=$1", [first]);
    await assert.rejects(a.query(change, [second]), { code: "23514" });
    await a.query("update auth.users set banned_until=null where id=$1", [first]);
    await a.query("begin");
    assert.equal((await a.query(change, [second])).rowCount, 1);
    const blocked = b.query("update public.profiles set status='disabled' where user_id=$1", [first])
      .then(() => "accepted", error => error.code);
    for (let i = 0; i < 100; i++) {
      const check = await a.query("select pg_backend_pid() = any(pg_blocking_pids($1)) as waiting", [b.processID]);
      if (check.rows[0].waiting) break;
      assert.ok(i < 99, "suspension did not wait for demotion");
      await delay(20);
    }
    await a.query("commit");
    assert.equal(await blocked, "23514");
    assert.equal((await a.query("select count(*)::int n from public.profiles join public.account_roles using(user_id) where status='active' and role_code='admin'")).rows[0].n, 1);
    console.log("Mixed update/suspension serialization, banned fallback and isolation checks PASS");
    console.log("Role change and auth deletion contract PASS");
  }
} finally {
  await Promise.all([a.end(), b.end()]);
}
