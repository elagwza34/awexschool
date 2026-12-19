import { expect, test } from "@playwright/test";

const restrictedPreviews = [
  "/admin/content", "/admin/curricula", "/admin/enrollments", "/admin/team", "/admin/users",
  "/admin/reports", "/admin/activity",
  "/admin/learn/math-prep-1", "/manager/activity", "/manager/team",
  "/parent/help", "/student/help", "/student/library",
  "/workspace/support/group-requests",
];

test("all restricted portal previews remain unavailable", async ({ request }) => {
  // Retired teacher aliases are authenticated before the dashboard redirect.
  const retired = await request.get("/teacher/content", { maxRedirects: 0 });
  expect(retired.status()).toBe(307);
  const login = new URL(retired.headers().location!, retired.url());
  expect(login.origin).toBe(new URL(retired.url()).origin);
  expect(login.pathname).toBe("/login");
  expect(login.searchParams.get("next")).toBe("/teacher/content");
  for (const path of restrictedPreviews) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    const destination = new URL(response.headers().location!, response.url());
    expect(destination.pathname, path).toBe("/account");
    expect(destination.searchParams.get("message"), path).toBe("section-unavailable");
    expect(destination.searchParams.get("portal"), path).toBe(path.split("/")[1]);
  }
});

test("retired owner routes remain absent", async ({ request }) => {
  for (const path of ["/owner/permissions", "/owner/settings"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("guests cannot enter any supported live portal namespace", async ({ request }) => {
  for (const path of ["/owner", "/student", "/student/progress", "/teacher", "/teacher/progress", "/parent", "/parent/progress", "/admin", "/manager", "/manager/requests", "/support", "/support/activity", "/support/requests", "/messages", "/notifications", "/reports"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toBe(`/login?next=${encodeURIComponent(path)}`);
  }
});

test("guest login redirects preserve protected conversation and customer-service deep links", async ({ request }) => {
  for (const path of [
    "/messages?thread=00000000-0000-4000-8000-000000000001",
    "/customer-service/requests?status=open",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    const destination = new URL(response.headers().location!, response.url());
    expect(destination.pathname).toBe("/login");
    expect(destination.searchParams.get("next")).toBe(path);
  }
});
