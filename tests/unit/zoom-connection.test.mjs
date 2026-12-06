import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const stubs = {
      "@/lib/supabase/server": "export const getAccount=async()=>({roles:globalThis.zoomRole});",
      "./provider-config": "export const readMeetingProviderConfig=()=>({zoom:globalThis.zoomFixture});",
    };
    return Object.hasOwn(stubs, specifier)
      ? { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true }
      : nextResolve(specifier, context);
  },
});

const { verifyZoomConnection } = await import("../../src/features/integrations/meetings/zoom-connection.ts");

test("Zoom verification requires an admin and a successful authenticated provider read", async (context) => {
  globalThis.zoomRole = ["teacher"];
  globalThis.zoomFixture = { accountId: "fixture", clientId: "test-id", secret: "fixture-secret" };
  const fetch = context.mock.method(globalThis, "fetch", async () => {
    throw Error("fixture private provider response");
  });
  assert.match(await verifyZoomConnection(), /للإدارة فقط/);
  assert.equal(fetch.mock.callCount(), 0);

  globalThis.zoomRole = ["admin"];
  globalThis.zoomFixture = null;
  assert.match(await verifyZoomConnection(), /غير مكتملة/);
  assert.equal(fetch.mock.callCount(), 0);

  globalThis.zoomFixture = { accountId: "fixture", clientId: "test-id", secret: "fixture-secret" };
  assert.doesNotMatch(await verifyZoomConnection(), /private provider|fixture-secret/);
  assert.equal(fetch.mock.callCount(), 1);

  fetch.mock.mockImplementation(async (url, init) => {
    if (String(url) === "https://zoom.us/oauth/token") {
      assert.equal(init.body.get("grant_type"), "account_credentials");
      assert.equal(init.redirect, "error");
      return Response.json({ access_token: "fixture-token" });
    }
    assert.equal(String(url), "https://api.zoom.us/v2/users/me");
    assert.equal(init.headers.Authorization, "Bearer fixture-token");
    return Response.json({ id: "authorized-account" });
  });
  const result = await verifyZoomConnection();
  assert.match(result, /تم التحقق/);
  assert.doesNotMatch(result, /fixture-token|authorized-account/);
  assert.equal(fetch.mock.callCount(), 3);
});
