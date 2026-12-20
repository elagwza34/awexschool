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
const { adminNavigationDomains, dashboardFor, dashboardRoles, liveDashboardPaths } =
  await import("../../src/features/auth/dashboard-roles.ts");
const { routeAccessRedirect } = await import("../../src/features/auth/route-access.ts");

test("owner-free: admin resolves to the canonical dashboard and link model", () => {
  assert.equal(dashboardFor(["admin"]), "/admin");
  assert.equal(liveDashboardPaths.has("/owner"), false);
});

test("each role appears once in the dashboard picker", () => {
  const roles = dashboardRoles.map(({ role }) => role);
  assert.deepEqual([...new Set(roles)], roles);
});

test("admin receives administrative links and the proxy enforces the admin boundary", () => {
  const hrefs = (role) => adminNavigationDomains([role]).flatMap(({ links }) => links.map(({ href }) => href));
  const admin = hrefs("admin");
  for (const href of ["/admin/permissions", "/admin/integrations", "/admin/settings"]) {
    assert.ok(admin.includes(href), href);
  }
  const nav = source("src/shared/components/layout/live-portal-navigation.tsx");
  assert.match(nav, /adminNavigationDomains\(roles\)/);
  assert.doesNotMatch(nav, /roles\.includes\("owner"\)/);
  assert.equal(routeAccessRedirect("/admin", { authenticated: true, roles: ["admin"] }), null);
  assert.equal(routeAccessRedirect("/admin", { authenticated: true, roles: ["student"] }), "/?message=denied");
  assert.equal(routeAccessRedirect("/admin", { authenticated: true, roles: ["owner"] }), "/?message=denied");
});

test("the administrative sidebar has five ordered groups and eighteen unique admin destinations", () => {
  const groups = adminNavigationDomains(["admin"]);
  assert.deepEqual(groups.map(({ label, links }) => [label, links.length]), [
    ["الإدارة العامة", 2], ["الإدارة التعليمية", 8], ["الإدارة المالية", 1],
    ["التواصل والعمليات", 2], ["الرقابة والإدارة", 5],
  ]);
  const routes = groups.flatMap(({ links }) => links.map(({ href }) => href));
  assert.equal(new Set(routes).size, 18);
  assert.ok(!routes.includes("/admin/approvals"));
  assert.ok(liveDashboardPaths.has("/admin/approvals"));
  assert.ok(!routes.includes("/notifications"));
  assert.deepEqual(routes.slice(4, 7), ["/admin/groups", "/admin/remedial-classes", "/admin/schedule"]);
  assert.ok(routes.every((href) => liveDashboardPaths.has(href)));
});

test("student navigation uses separate conversations and reports without a finance shortcut", () => {
  const roles = source("src/features/auth/dashboard-roles.ts");
  const nav = source("src/shared/components/layout/live-portal-navigation.tsx");
  const sections = source("src/features/auth/student-sections.ts");
  assert.match(roles, /if \(role === "student"\) return \[\.\.\.studentNavigation\]/);
  assert.match(nav, /current\.role === "student".*AcademicShell student/);
  assert.equal(sections.match(/href:/g).length, 12);
  assert.ok(sections.includes('href: "/messages"'));
  assert.ok(sections.includes('href: "/student/reports"'));
  assert.doesNotMatch(sections, /finance|payments|notifications/);
  assert.doesNotMatch(nav, /action=\{signOut\}|href: "\/notifications"/);
});

test("the header notification badge uses the inbox count and preserves scoped read actions", () => {
  const notifications = source("src/features/messaging/notifications.tsx");
  assert.match(source("src/features/messaging/notification-menu.tsx"), /unread > 0.*unread > 99 \? "99\+" : unread/);
  assert.match(notifications, /from\("in_app_notifications"\)/);
  assert.match(notifications, /rpc\("mark_notifications_read"/);
  assert.match(notifications, /inbox\?\.revision/);
  assert.doesNotMatch(notifications, /href="\/notifications"/);
});
