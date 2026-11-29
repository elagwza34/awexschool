import assert from "node:assert/strict";
import test from "node:test";
import { financeTransactionsCsv, financeReportRange } from "../../src/features/finance/export.ts";

const posting = { id: 22, course: "مقرر", group_id: null, kind: "refund", currency: "EGP", amount_minor: "-9007199254740993", posted_at: "2026-11-29T12:00:00+00:00" };

test("Finance CSV keeps UTF-8, signed exact minor units and escaped fields", () => {
  assert.equal(financeTransactionsCsv([{ ...posting, course: 'مقرر, "أ"\nب' }]),
    '\uFEFFid,course,group,kind,currency,minor_units,posted_at\r\n22,"مقرر, ""أ""\nب","","refund","EGP",-9007199254740993,"2026-11-29T12:00:00+00:00"\r\n');
});

test("Finance CSV neutralizes text formulas including invisible prefixes", () => {
  for (const value of ["=SUM(1)", "+1", "-1", "@SUM(1)", "\ttext", "\rtext", "\ntext", "\uFEFF =1", "\u200b=1"]) {
    assert.ok(financeTransactionsCsv([{ ...posting, course: value }]).includes(`,"'${value}",`), value);
  }
  assert.throws(() => financeTransactionsCsv([{ ...posting, amount_minor: "=1" }]));
});

test("Finance range fails closed on clock and date errors", () => {
  const from = "2026-11-01", until = "2026-11-29";
  assert.equal(financeReportRange(undefined, undefined, null), null);
  assert.equal(financeReportRange("2026-02-30", until, null), null);
  assert.equal(financeReportRange(until, from, null), null);
  assert.deepEqual(financeReportRange(from, until, null), { from: from+"T00:00:00.000Z", until: until+"T00:00:00.000Z" });
  assert.ok(financeReportRange(undefined, undefined, Date.parse(until)));
});
