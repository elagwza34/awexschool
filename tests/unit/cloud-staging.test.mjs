import assert from "node:assert/strict";
import test from "node:test";
import { checkCloudIdentity } from "../../scripts/verify-cloud-staging.mjs";

const linked = "ttldhvtrhsaiqxddcdwa";
const pin = { ref: "s".repeat(20), organization: "a".repeat(20), region: "eu-west-1" };
const row = { id: pin.ref, ref: pin.ref, organization_id: pin.organization, region: pin.region,
  name: "liveschool-staging", linked: false, status: "ACTIVE_HEALTHY" };

test("cloud preflight derives only the pinned project's HTTPS origin", () => {
  assert.equal(checkCloudIdentity([row], pin, linked), "https://" + pin.ref + ".supabase.co");
});

test("cloud preflight rejects production even if renamed and pinned", () => {
  assert.throws(() => checkCloudIdentity([{ ...row, id: linked, ref: linked }], { ...pin, ref: linked }, linked));
});

test("cloud preflight requires explicit approval, unique identity and unchanged CLI link", () => {
  assert.throws(() => checkCloudIdentity([row], null, linked));
  assert.throws(() => checkCloudIdentity([row], pin, pin.ref));
  assert.throws(() => checkCloudIdentity([], pin, linked));
  assert.throws(() => checkCloudIdentity([row, row], pin, linked));
});

test("cloud preflight rejects conflicting or inactive metadata", () => {
  for (const change of [{ id: linked }, { ref: linked }, { organization_id: "other" },
    { name: "liveschool" }, { region: "other" }, { linked: true }, { status: "PAUSED" }]) {
    assert.throws(() => checkCloudIdentity([{ ...row, ...change }], pin, linked));
  }
});
