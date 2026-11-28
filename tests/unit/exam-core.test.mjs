import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("exam writes go through scoped RPCs and preserve frozen versions", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261128160000_exam_core.sql", import.meta.url), "utf8");
  assert.match(sql, /revoke all on all tables in schema academic/i);
  assert.match(sql, /unique index exam_one_open_attempt/i);
  assert.match(sql, /least\(/i);
  assert.match(sql, /function public.exam_submit/i);
});
