import assert from "node:assert/strict";
import test from "node:test";
import {parseCatalogQuery} from "../../src/features/catalog/query.ts";
test("ambiguous filters are ignored and single query values are bounded", () => {
  assert.deepEqual(parseCatalogQuery({q:["first","second"],grade:["g1","g2"],subject:"math",track:["arabic","languages"]}),
    {q:"",grade:"",subject:"math",track:undefined});
  assert.equal(parseCatalogQuery({q:"a".repeat(400)}).q.length,120);
});
