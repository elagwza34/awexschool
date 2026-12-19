import assert from "node:assert/strict";
import test from "node:test";
import * as routeAccess from "../../src/features/auth/route-access.ts";
const { routeAccessRedirect, sessionVerificationMode } = routeAccess;

test("only exact private material endpoints use the signed-in file path", () => {
  for (const path of ["/api/portal-file", "/api/lesson-material"]) {
    for (const method of ["GET", "POST"]) assert.equal(routeAccess.isPrivateFileRequest(path, method), true);
    assert.equal(routeAccess.isPrivateFileRequest(path, "DELETE"), false);
    assert.equal(routeAccess.isPrivateFileRequest(path + "/other", "GET"), false);
  }
  for (const path of ["/api/meeting-sync", "/api/held-file", "/api/service-deadlines"])
    assert.equal(routeAccess.isPrivateFileRequest(path, "POST"), false);
});

test("the owner dashboard requires an admin role (owner-free)", () => {
  assert.equal(sessionVerificationMode("/owner"), "roles");
  assert.equal(routeAccessRedirect("/owner", { authenticated: false, roles: [] }), "/login?next=%2Fowner");
  // Owner-free: admin is the highest role; owner is retired.
  assert.equal(routeAccessRedirect("/owner", { authenticated: true, roles: ["admin"] }), null);
  for (const role of ["owner", "manager", "support", "customer_service", "student", "teacher", "parent"]) {
    assert.equal(routeAccessRedirect("/owner", { authenticated: true, roles: [role] }), "/?message=denied");
  }
});

test("customer service routes require their distinct authenticated role", () => {
  for (const pathname of ["/customer-service", "/customer-service/requests", "/customer-service/activity"]) {
    assert.equal(sessionVerificationMode(pathname), "roles");
    assert.equal(routeAccessRedirect(pathname, { authenticated: false, roles: [] }), `/login?next=${encodeURIComponent(pathname)}`);
    assert.equal(routeAccessRedirect(pathname, { authenticated: true, roles: ["customer_service"] }), null);
    for (const role of ["support", "manager", "admin", "owner", "student"]) {
      assert.equal(routeAccessRedirect(pathname, { authenticated: true, roles: [role] }), "/?message=denied");
    }
  }
});

test("guests are redirected from every live portal namespace to login with a safe next path", () => {
  for (const path of [
    "/student",
    "/student/attendance",
    "/teacher/sessions",
    "/parent/courses",
    "/admin/catalog",
    "/manager/requests",
    "/support/activity",
    "/workspace/student/overview",
  ]) {
    assert.equal(
      routeAccessRedirect(path, { authenticated: false, roles: [] }),
      `/login?next=${encodeURIComponent(path)}`,
      path,
    );
  }
});

test("authenticated users are redirected away from login and registration", () => {
  for (const path of ["/login", "/register"]) {
    assert.equal(routeAccessRedirect(path, { authenticated: true, roles: ["student"] }), "/");
  }
});

test("public routes do not receive an authentication redirect", () => {
  for (const path of ["/", "/courses", "/teachers", "/reset-password", "/account/callback"]) {
    assert.equal(routeAccessRedirect(path, { authenticated: false, roles: [] }), null, path);
  }
});

test("admin and manager routes allow only admin or manager roles (owner-free)", () => {
  for (const path of ["/admin", "/admin/catalog", "/manager", "/manager/team"]) {
    for (const role of ["admin", "manager"]) {
      assert.equal(routeAccessRedirect(path, { authenticated: true, roles: [role] }), null, `${path} ${role}`);
    }
    for (const role of ["student", "teacher", "parent", "support", "owner"]) {
      assert.equal(routeAccessRedirect(path, { authenticated: true, roles: [role] }), "/?message=denied", `${path} ${role}`);
    }
    assert.equal(routeAccessRedirect(path, { authenticated: true, roles: [] }), "/?message=denied", path);
  }
});

test("non-admin live portals allow authenticated users to continue to page-level checks", () => {
  for (const path of ["/student", "/teacher", "/parent", "/support"]) {
    assert.equal(routeAccessRedirect(path, { authenticated: true, roles: ["student"] }), null, path);
  }
});

test("proxy verifies identities only where it makes an access decision", () => {
  for (const path of ["/login", "/register", "/account/teacher", "/student", "/teacher/sessions", "/parent/courses", "/support/activity", "/workspace/student/overview"]) {
    assert.equal(sessionVerificationMode(path), "user", path);
  }
  for (const path of ["/admin", "/admin/catalog", "/manager", "/manager/team"]) {
    assert.equal(sessionVerificationMode(path), "roles", path);
  }
  for (const path of ["/", "/courses", "/teachers", "/account", "/account/callback", "/reset-password", "/teachers/apply", "/dashboards"]) {
    assert.equal(sessionVerificationMode(path), "none", path);
  }
});

test("applicant dashboard requires a session without granting the teacher role",()=>{
  assert.equal(routeAccessRedirect("/account/teacher",{authenticated:false,roles:[]}),"/login?next=%2Faccount%2Fteacher");
  assert.equal(routeAccessRedirect("/account/teacher",{authenticated:true,roles:[]}),null);
});
