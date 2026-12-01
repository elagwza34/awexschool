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

test("Owner and Admin resolve to the same canonical dashboard and link model", () => {
  assert.equal(dashboardFor(["owner"]), "/admin");
  assert.equal(dashboardFor(["admin"]), "/admin");
  assert.equal(dashboardFor(["admin", "owner"]), "/admin");
  assert.deepEqual(dashboardLinks("owner"), dashboardLinks("admin"));
  assert.equal(liveDashboardPaths.has("/owner"), true);
  assert.match(source("src/app/(portals)/owner/page.tsx"), /redirect\("\/admin"\)/);
});

test("administrative navigation and home preserve owner-only privileges", () => {
  const hrefs = (role) => adminNavigationDomains([role]).flatMap(({ links }) => links.map(({ href }) => href));
  const admin = hrefs("admin");
  const owner = hrefs("owner");
  assert.deepEqual(owner.filter((href) => !admin.includes(href)), [
    "/admin/permissions", "/admin/integrations", "/admin/settings",
  ]);
  for (const href of owner) {
    assert.ok(href === "/account" || liveDashboardPaths.has(href), href);
  }
  const nav = source("src/shared/components/layout/live-portal-navigation.tsx");
  assert.match(nav, /roles\.includes\("owner"\)/);
  assert.match(nav, /adminNavigationDomains\(roles\)/);
  const home = source("src/dashboards/admin/pages/overview.tsx");
  assert.match(home, /const canManagePlatform =\s*account\.roles\.includes\("owner"\)/);
});

test("the administrative sidebar has five ordered groups and twenty unique Owner destinations", () => {
  const groups = adminNavigationDomains(["owner"]);
  assert.deepEqual(groups.map(({ label, links }) => [label, links.length]), [
    ["الإدارة العامة", 3], ["الإدارة التعليمية", 8], ["الإدارة المالية", 1],
    ["التواصل والعمليات", 3], ["الرقابة والإدارة", 5],
  ]);
  const routes = groups.flatMap(({ links }) => links.map(({ href }) => href));
  assert.equal(new Set(routes).size, 20);
  assert.deepEqual(routes.slice(5, 8), ["/admin/groups", "/admin/remedial-classes", "/admin/schedule"]);
  assert.ok(routes.every((href) => liveDashboardPaths.has(href)));
});
