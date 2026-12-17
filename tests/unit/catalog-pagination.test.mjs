import assert from "node:assert/strict";
import test from "node:test";
import { catalogPage } from "../../src/features/catalog/query.ts";

test("catalog page defaults safely and stays within filtered results", () => {
  for (const value of ["", undefined, ["2"], "2junk", "-2", "0", "9".repeat(35)]) {
    assert.equal(catalogPage(value, 48, 12), 1);
  }
  assert.equal(catalogPage("3", 13, 12), 2);
  assert.equal(catalogPage("2", 0, 12), 1);
  assert.equal(catalogPage("2", 25, 12), 2);
});
