import { stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { expect, test } from "@playwright/test";
import { acceptanceRoutes, isReadOnlyRequest } from "../../scripts/read-only-acceptance.mjs";

test("guest boundary preserves Site Lock and dashboard protection", async ({ request, baseURL }) => {
  if (baseURL === "https://liveschool.awexen.com") {
    expect((await request.get("/", { maxRedirects: 0 })).status()).toBe(401);
  }
  const dashboard = await request.get("/admin", { maxRedirects: 0 });
  if (baseURL === "https://liveschool.awexen.com" && dashboard.status() === 401) return;
  expect(dashboard.status()).toBe(307);
  expect(new URL(dashboard.headers().location, baseURL).pathname).toBe("/login");
});

for (const [role, dashboard] of Object.entries(acceptanceRoutes)) {
  test(`${role} can open its protected dashboard and Messages using a dedicated QA session`, async ({ browser, baseURL }) => {
    const directory = process.env.LIVESCHOOL_QA_STATE_DIR;
    if (process.env.LIVESCHOOL_QA_READONLY !== "1" || !directory || !isAbsolute(directory)) {
      throw new Error("Set LIVESCHOOL_QA_READONLY=1 and LIVESCHOOL_QA_STATE_DIR to the restricted absolute QA session directory");
    }
    const state = join(directory, role + ".json");
    if (!(await stat(state).catch(() => null))?.isFile()) throw new Error(`Missing dedicated ${role} QA session state`);
    const context = await browser.newContext({
      baseURL, storageState: state, javaScriptEnabled: true, serviceWorkers: "block", acceptDownloads: false,
    });
    try {
      await context.routeWebSocket("**/*", (socket) => socket.close());
      await context.route("**/*", (route) => {
        const request = route.request();
        return isReadOnlyRequest(baseURL, request.url(), request.method())
          ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      for (const path of [dashboard, "/messages"]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        expect(new URL(page.url()).href, path).toBe(new URL(path, baseURL).href);
        await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      }
      if (role === "owner" || role === "admin") {
        await page.goto("/admin/settings");
        await expect(page).toHaveURL(new URL(role === "owner" ? "/admin/settings" : "/account", baseURL).href);
      }
    } finally {
      await context.close();
    }
  });
}
