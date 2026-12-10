import assert from "node:assert/strict";
import test from "node:test";
import { cairoDay, cairoDayStart, resolveDateRange } from "../../src/features/attendance/lib/attendance-period.ts";

test("Cairo reporting uses the actual first instant of each civil day", () => {
  assert.equal(cairoDayStart("2026-12-11"), "2026-12-10T22:00:00.000Z");
  assert.equal(cairoDayStart("2026-04-24"), "2026-04-23T22:00:00.000Z");
  assert.equal(cairoDayStart("2026-04-25"), "2026-04-24T21:00:00.000Z");
  assert.equal(cairoDay(new Date("2026-12-10T22:00:00Z")), "2026-12-11");
});

test("attendance period honors custom end and counts civil days", () => {
  const now = new Date("2026-12-10T22:01:00Z");
  assert.deepEqual(resolveDateRange("last7", undefined, now), { from: "2026-12-05", to: "2026-12-11" });
  assert.deepEqual(resolveDateRange("custom", { from: "2026-12-02", to: "2026-12-04" }, now),
    { from: "2026-12-02", to: "2026-12-04" });
});
