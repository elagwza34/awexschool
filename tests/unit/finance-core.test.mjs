import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("commercial writes require explicit grants and preserve posted records", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261128170000_finance_core.sql",import.meta.url),"utf8");
  assert.match(sql,/revoke all on all tables in schema finance/i);
  assert.match(sql,/unique index finance_unique_payment_reference/i);
  assert.match(sql,/function public.finance_settle_payment/i);
  assert.match(sql,/function public.finance_settle_refund/i);
});
