import assert from "node:assert/strict";
import test from "node:test";
import { activityTotals, reportingCsv, reportingPeriod } from "../../src/features/reporting/activity.ts";

test("report date bounds enforce a contiguous comparison of equal length", () => {
  assert.deepEqual(reportingPeriod("2026-11-01", "2026-11-28", "2026-11-28"), {
    from: "2026-11-01", until: "2026-11-28", previousFrom: "2026-10-05",
  });
  assert.equal(reportingPeriod("2026-02-30", "2026-03-02", "2026-11-28"), null);
  assert.equal(reportingPeriod("2026-01-01", "2026-11-28", "2026-11-28"), null);
});

test("report totals preserve exact minor units and signed refunds", () => {
  const day = "2026-11-28";
  const totals = activityTotals([
    { day, metric: "finance_collection", amount: "9007199254740993" },
    { day, metric: "finance_collection", amount: "5" },
    { day, metric: "finance_refund", amount: "-4" },
  ]);
  assert.equal(totals.get("finance_collection"), 9007199254740998n);
  assert.equal(totals.get("finance_refund"), -4n);
});

test("CSV preserves negative numeric entries and rejects formula or delimiter injections", () => {
  const day = "2026-11-28";
  assert.equal(reportingCsv([
    { day, metric: "cases_in-progress", amount: "2" },
    { day, metric: "finance_refund", amount: "-10" },
    { day, metric: "=BAD()", amount: "1" },
    { day, metric: "finance_refund", amount: "+1+2" },
  ]), "date,metric,value\r\n2026-11-28,cases_in-progress,2\r\n2026-11-28,finance_refund,-10");
});
