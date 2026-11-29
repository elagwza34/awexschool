import assert from "node:assert/strict";
import test from "node:test";
import { acceptanceOrigin, acceptanceRoutes, isReadOnlyRequest } from "../../scripts/read-only-acceptance.mjs";

test("read-only QA accepts only the exact live origin or a loopback origin", () => {
  assert.equal(acceptanceOrigin("https://liveschool.awexen.com"), "https://liveschool.awexen.com");
  assert.equal(acceptanceOrigin("http://127.0.0.1:3100/"), "http://127.0.0.1:3100");
  for (const invalid of ["http://liveschool.awexen.com", "https://liveschool.awexen.com.evil.test", "https://liveschool.awexen.com/admin", "http://127.0.0.1:3100?test=1", "http://x@127.0.0.1"]) {
    assert.throws(() => acceptanceOrigin(invalid));
  }
});

test("read-only QA blocks browser writes and other origins", () => {
  const origin = "https://liveschool.awexen.com";
  assert.equal(isReadOnlyRequest(origin, origin + "/messages", "GET"), true);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal(isReadOnlyRequest(origin, origin + "/messages", method), false);
  }
  assert.equal(isReadOnlyRequest(origin, "https://other.example/messages", "GET"), false);
  assert.equal(isReadOnlyRequest(origin, "data:text/html,example", "GET"), false);
});

test("read-only QA declares eight technical roles and seven dashboard paths", () => {
  assert.equal(Object.keys(acceptanceRoutes).length, 8);
  assert.equal(new Set(Object.values(acceptanceRoutes)).size, 7);
  assert.equal(acceptanceRoutes.owner, "/admin");
  assert.equal(acceptanceRoutes.admin, "/admin");
});
