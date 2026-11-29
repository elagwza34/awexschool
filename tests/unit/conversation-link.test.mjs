import assert from "node:assert/strict";
import test from "node:test";
import { conversationHref, conversationSelection } from "../../src/features/messaging/conversation-link.ts";
import { safeLoginNextPath } from "../../src/features/auth/auth-redirect.ts";

test("conversation links accept one UUID and reject duplicate or malformed values", () => {
  const thread = "00000000-0000-4000-8000-000000000001";
  const ticket = "00000000-0000-4000-8000-000000000002";
  assert.deepEqual(conversationSelection({ thread }), { thread, ticket: undefined });
  assert.deepEqual(conversationSelection({ thread: [thread], ticket: "invalid" }), { thread: undefined, ticket: undefined });
  assert.deepEqual(conversationSelection({ thread, ticket }), { thread: undefined, ticket });
  assert.equal(conversationHref({ thread, ticket }), `/messages?ticket=${ticket}`);
  assert.equal(conversationHref({ thread: "https://example.test" }), "/messages");
});

test("login return accepts exact owner and customer-service destinations", () => {
  for (const route of ["/owner", "/customer-service/requests?status=open"]) assert.equal(safeLoginNextPath(route), route);
  assert.notEqual(safeLoginNextPath("/owner-example"), "/owner-example");
});
