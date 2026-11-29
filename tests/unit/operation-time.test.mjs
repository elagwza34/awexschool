import assert from "node:assert/strict";
import test from "node:test";
import { cairoOperationInput, parseOperationTime } from "../../src/features/dashboards/session-time.ts";

test("business form timestamps use Cairo time and accept legacy explicit offsets", () => {
  assert.equal(parseOperationTime("2026-12-01T12:05"), "2026-12-01T10:05:00.000Z");
  assert.equal(parseOperationTime("2026-08-01T12:05:13.125"), "2026-08-01T09:05:13.125Z");
  assert.equal(cairoOperationInput("2026-08-01T09:05:13.125Z"), "2026-08-01T12:05:13.125");
  assert.equal(parseOperationTime("2026-12-01T12:00:00+02:00"), "2026-12-01T12:00:00+02:00");
});

test("invalid times fail closed and unchanged submillisecond timestamps are preserved", () => {
  assert.equal(parseOperationTime("2026-02-30T12:05"), null);
  assert.equal(parseOperationTime("2026-12-01T12:05:60"), null);
  assert.equal(parseOperationTime("2026-12-01T24:00:00Z"), null);
  const stored = "2026-12-01T10:12:00.000005+00:00";
  assert.equal(parseOperationTime(cairoOperationInput(stored), stored), stored);
  assert.equal(parseOperationTime("2026-12-01T12:13", stored), "2026-12-01T10:13:00.000Z");
});
