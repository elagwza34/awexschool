import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const sql = (q) =>
  promisify(execFile)("C:/Program Files/PostgreSQL/17/bin/psql.exe", [
    "-XAtq",
    "-h",
    "127.0.0.1",
    "-p",
    process.argv[2],
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    q,
  ]);
const id = (
  await sql("select id from liveschool_internal.intro_versions where state='under_review'")
).stdout.trim();
const admin = "set role authenticated; set test.actor='00000000-0000-4000-8000-000000000003';";
const results = await Promise.allSettled(
  [1, 2].map(() => sql(admin + "select intro_transition('" + id + "','published',null,42)")),
);
assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
await sql(
  "select check_it((select count(*) from in_app_notifications)=6); set role anon; select check_it(intro_play('" +
    id +
    "') is not null);reset role;update profiles set status='disabled' where right(user_id::text,1)='1'; select check_it(intro_play('" +
    id +
    "') is null);update profiles set status='active';" +
    admin +
    "select intro_transition('" +
    id +
    "','unpublished','removed');reset role;set test.actor='';set role anon;select check_it(intro_play('" +
    id +
    "') is null)",
);
console.log("atomic replacement, duplicate approval, suspension and unpublish PASS");
