import assert from "node:assert/strict";
import test from "node:test";
import { paymentReference, sameReceipt } from "../../src/features/finance/payment-retry.ts";

test("payment references follow the database format before uploading any file", () => {
  assert.equal(paymentReference("  aB 1 -_./  "), "AB1-_./");
  for (const ref of [" ", "x", "x".repeat(101), "bad@ref", "دفعة"]) assert.equal(paymentReference(ref), null);
});

test("receipt retries require the same bytes, even for two equally sized files", async () => {
  const receipt = new Blob(["%PDF-1"]);
  assert.equal(await sameReceipt(receipt, new Blob(["%PDF-1"])), true);
  for (const other of [null, new Blob([]), new Blob(["%PDF-2"]), new Blob(["%PDF-11"])]) {
    assert.equal(await sameReceipt(receipt, other), false);
  }
});
