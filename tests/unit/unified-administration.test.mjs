import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("Owner and Admin resolve to the same canonical dashboard and link model", () => {
  const roles = source("src/features/auth/dashboard-roles.ts");
  assert.match(roles, /role === "owner" \|\| role === "admin"\) return adminWorkspaceSections/);
  assert.match(roles, /roles\.includes\("owner"\) \|\| roles\.includes\("admin"\)\) return "\/admin"/);
  assert.match(source("src/app/(portals)/owner/page.tsx"), /redirect\("\/admin"\)/);
});

test("administrative navigation and home preserve owner-only privileges", () => {
  const nav = source("src/components/layout/live-portal-navigation.tsx");
  assert.match(nav, /roles\.includes\("owner"\)/);
  assert.match(nav, /adminNavigationDomains\(roles\)/);
  const home = source("src/app/(portals)/admin/page.tsx");
  assert.match(home, /const canManagePlatform =\s*account\.roles\.includes\("owner"\)/);
});
