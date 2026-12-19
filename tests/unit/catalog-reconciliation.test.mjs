import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareCatalog } from "../../scripts/reconcile-catalog.mjs";

const data = JSON.parse(readFileSync("docs/audits/master-production-readiness/phase-objects.json"))
  .filter(r => r.definition !== null).map(({ kind, name, definition }) => ({ kind, object_name: name, definition }));

test("catalog reconciliation rejects truncated, duplicate and digest-free input", () => {
  assert.equal(data.length, 2486);
  assert.deepEqual(compareCatalog(data, data.length), []);
  assert.throws(() => compareCatalog(data, data.length + 1), /Incomplete/);
  assert.throws(() => compareCatalog([data[0], data[0]], 2), /duplicate/);
  assert.throws(() => compareCatalog([{ kind: "function", object_name: "example()", definition: "[]" }], 1), /digest/);
});

test("catalog reports routine digest and policy changes separately from additions and removals", () => {
  const copy = structuredClone(data);
  for (const [kind, i, replacement] of [["function", 5, "0".repeat(32)], ["policy", 2, "false /* test */"]]) {
    const row = copy.find(r => r.kind === kind);
    const parts = JSON.parse(row.definition);
    parts[i] = replacement;
    row.definition = JSON.stringify(parts);
  }
  copy[0].object_name += "_test";
  const changes = compareCatalog(copy, copy.length);
  assert.deepEqual(changes.map(c => c.fields ?? c.change), ["local only", ["body digest"], ["using"], "export only"]);
});
