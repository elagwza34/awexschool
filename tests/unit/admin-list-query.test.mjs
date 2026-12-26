import test from "node:test";
import assert from "node:assert/strict";
import {
  listWindow,
  queueWindow,
  anyText,
  isReference,
} from "../../src/dashboards/admin/components/admin-list-query.ts";

test("admin windows have contiguous inclusive PostgREST bounds and whitelisted sizes", () => {
  for (const n of [10, 25, 50, 100]) {
    const a = listWindow({ size: String(n) }),
      b = listWindow({ size: String(n), page: "2" });
    assert.equal(a.end + 1, b.start);
    assert.equal(b.end, 2 * n - 1);
  }
  assert.equal(listWindow({ page: "0", size: "100000" }).size, 25);
  assert.equal(listWindow({ page: "-2" }).start, 0);
  assert.equal(listWindow({ page: ["2"] }).page, 1);
});

test("admin list patterns escape wildcards and keep OR punctuation inside each literal", () => {
  const { pattern } = listWindow({ q: '  50%_a"b,(c)  ' });
  assert.equal(pattern, '%50\\%\\_a"b,(c)%');
  assert.equal(anyText(["title"], pattern), 'title.ilike."%50\\\\%\\\\_a\\"b,(c)%"');
  assert.ok(isReference("12345678-1234-1234-1234-123456789abc"));
  assert.ok(!isReference("12345678-1234-1234-1234-123456789abc,status.eq.new"));
});

test("secondary queues paginate independently and only return matching records", () => {
  const rows = Array.from({ length: 24 }, (_, i) => ({ name: "QA " + i }));
  const filters = { "doc.page": "2", "doc.size": "10", "doc.q": "qa", "parent.q": "n/a", q: "ignored" };
  const page = queueWindow(rows, filters, "doc", (row) => row.name);
  assert.equal(page.total, 24);
  assert.deepEqual(page.rows, rows.slice(10, 20));
  assert.equal(queueWindow(rows, filters, "parent", (row) => row.name).total, 0);
});
