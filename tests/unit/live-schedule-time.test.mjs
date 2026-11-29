import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cairoSessionInput } from "../../src/features/dashboards/session-time.ts";

test("live schedule uses Cairo for event dates and its Today navigation", () => {
  assert.equal(cairoSessionInput(new Date("2026-11-29T22:30:00Z")), "2026-11-30T00:30");
  const live = readFileSync(new URL("../../src/features/dashboards/live-operations-section.tsx", import.meta.url), "utf8");
  assert.match(live, /cairoSessionInput\(new Date\(r\.starts_at\)\)/);
  assert.equal([...live.matchAll(/today=\{scheduleToday\}/g)].length, 2);
  const calendar = readFileSync(new URL("../../src/features/dashboards/role-week-calendar.tsx", import.meta.url), "utf8");
  assert.match(calendar, /setDate\(today\)/);
});
