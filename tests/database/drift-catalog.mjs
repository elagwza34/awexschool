import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";

const dir = "docs/audits/master-production-readiness/";
const port = Number(process.argv[2]);
assert.ok(port >= 1024 && port <= 65535 && process.env.PGPASSWORD);
const db = new pg.Client({ host: "127.0.0.1", port, database: "drift_fixture", user: "postgres", statement_timeout: 30000 });
const baseline = JSON.parse(readFileSync(dir + "production-catalog.json", "utf8"));
const map = new Map();
const put = (kind, name, value) => map.set(kind + "|" + name, value);
for (const t of baseline.objects) {
  put("relation", t.table, t.kind + ":" + t.rls);
  for (const c of t.columns) put("column", t.table + "." + c, "present");
  for (const [role, grants] of Object.entries(t.grants)) {
    for (const op of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      put("table grant", [t.table, role, op].join("."), String(grants.includes(op)));
    }
  }
  for (const trigger of t.triggers ?? []) put("trigger", t.table + "." + trigger.split(" ")[2], trigger);
  for (const [name, ...rest] of t.policies ?? []) put("policy", t.table + "." + name, JSON.stringify(rest));
}
for (const r of baseline.routines) put("function", r.function, JSON.stringify([r.definer, r.volatility, r.path, r.owner, r.execute]));
for (const [id, published] of baseline.buckets) put("storage bucket", id, String(published));
for (const name of baseline.storage_policies.slice(1, -1).split(",")) put("storage policy", name.replaceAll('"', ""), "present");

await db.connect();
try {
  const { rows } = await db.query(readFileSync(dir + "sql/catalog-readonly.sql", "utf8"));
  const comparison = rows.map(({ kind, object_name: name, definition }) => {
    const key = kind + "|" + name;
    const snapshot = map.get(key);
    map.delete(key);
    let local = definition;
    if (kind === "function") local = JSON.stringify(JSON.parse(definition).slice(0, 5));
    if (kind === "policy") local = JSON.stringify(JSON.parse(definition));
    if (["column", "storage policy"].includes(kind)) local = "present";
    let result = snapshot === undefined ? "no prior match" : snapshot === local ? "matched fields" : "review difference";
    if (kind === "constraint" || kind === "index" || kind === "column grant") {
      result = "missing snapshot fields";
      const table = name.slice(0, name.lastIndexOf("."));
      if (kind === "constraint" && baseline.objects.find(t => t.table === table)?.fk?.includes(definition)) result = "matched FK definition";
    }
    return { kind, name, definition, snapshot: snapshot ?? null, result };
  });
  for (const [key, snapshot] of map) {
    const [kind, name] = key.split("|");
    comparison.push({ kind, name, definition: null, snapshot, result: "snapshot only" });
  }
  assert.ok(rows.length > 1000);
  writeFileSync(dir + "phase-objects.json", JSON.stringify(comparison, null, 2) + "\n");
  console.log("Compared", comparison.length, "object and privilege records");
} finally {
  await db.end();
}
