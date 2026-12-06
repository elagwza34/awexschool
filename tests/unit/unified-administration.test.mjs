import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier.startsWith("@/")
      ? { url: new URL("../../src/" + specifier.slice(2) + ".ts", import.meta.url).href, shortCircuit: true }
      : nextResolve(specifier, context);
  },
});
const { adminNavigationDomains, dashboardFor, dashboardLinks, liveDashboardPaths } =
  await import("../../src/features/auth/dashboard-roles.ts");

test("owner-free: admin resolves to the canonical dashboard and link model", () => {
  assert.equal(dashboardFor(["admin"]), "/admin");
  assert.equal(liveDashboardPaths.has("/owner"), false);
});

test("owner-free: admin is the highest role and receives all administrative links", () => {
  const hrefs = (role) => adminNavigationDomains([role]).flatMap(({ links }) => links.map(({ href }) => href));
  const admin = hrefs("admin");
  for (const href of ["/admin/permissions", "/admin/integrations", "/admin/settings"]) {
    assert.ok(admin.includes(href), href);
  }
  const nav = source("src/shared/components/layout/live-portal-navigation.tsx");
  assert.match(nav, /adminNavigationDomains\(roles\)/);
  assert.doesNotMatch(nav, /roles\.includes\("owner"\)/);
  const home = source("src/dashboards/admin/pages/overview.tsx");
  assert.match(home, /const canManagePlatform =\s*account\.roles\.includes\("admin"\)/);
});

test("the administrative sidebar has five ordered groups and nineteen unique admin destinations", () => {
  const groups = adminNavigationDomains(["admin"]);
  assert.deepEqual(groups.map(({ label, links }) => [label, links.length]), [
    ["الإدارة العامة", 3], ["الإدارة التعليمية", 8], ["الإدارة المالية", 1],
    ["التواصل والعمليات", 2], ["الرقابة والإدارة", 5],
  ]);
  const routes = groups.flatMap(({ links }) => links.map(({ href }) => href));
  assert.equal(new Set(routes).size, 19);
  assert.ok(!routes.includes("/notifications"));
  assert.deepEqual(routes.slice(5, 8), ["/admin/groups", "/admin/remedial-classes", "/admin/schedule"]);
  assert.ok(routes.every((href) => liveDashboardPaths.has(href)));
});

test("student navigation uses separate conversations and reports without a finance shortcut", () => {
  const roles = source("src/features/auth/dashboard-roles.ts");
  const nav = source("src/shared/components/layout/live-portal-navigation.tsx");
  assert.match(roles, /role === "student" \? \{ \.\.\.messagesLink, label: "المحادثات"/);
  assert.match(nav, /current\.role !== "student".*roles\.every/);
  assert.match(nav, /reportingDashboardHref\(current\.role === "student" \? \["student"\] : roles\)/);
  assert.doesNotMatch(nav, /action=\{signOut\}|href: "\/notifications"/);
});

test("the header notification badge uses the inbox count and preserves scoped read actions", () => {
  const notifications = source("src/features/messaging/notifications.tsx");
  assert.match(notifications, /unread > 0.*unread > 99 \? "99\+" : unread/);
  assert.match(notifications, /from\("in_app_notifications"\)/);
  assert.match(notifications, /rpc\("mark_notifications_read"/);
  assert.match(notifications, /inbox\?\.revision/);
  assert.doesNotMatch(notifications, /href="\/notifications"/);
});
