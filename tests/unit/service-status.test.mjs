import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { requestedServiceStatus } from "../../src/features/dashboards/service-status.ts";

test("a queue deep link selects only a known status", () => {
  for (const status of ["new", "in-progress", "resolved"]) assert.equal(requestedServiceStatus(status), status);
  for (const status of [null, undefined, "done", ["new"], ["new", "resolved"]]) assert.equal(requestedServiceStatus(status), "all");
});

test("Manager homepage metrics use the session and match the escalated queue scope", () => {
  const overview = readFileSync(new URL("../../src/features/dashboards/operations-overview.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(overview, /ownerClient/);
  assert.match(overview, /eq\("escalated_manager_id", account\.user\.id\)/);
  assert.match(overview, /\/manager\/requests\?status=/);
});
