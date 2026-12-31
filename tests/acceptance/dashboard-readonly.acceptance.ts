import { stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { expect, test } from "@playwright/test";
import { acceptanceRoutes, isReadOnlyRequest } from "../../scripts/read-only-acceptance.mjs";

const teacherPaths = [
  "/teacher", "/teacher/courses", "/teacher/groups", "/teacher/remedial-classes",
  "/teacher/sessions", "/teacher/attendance", "/teacher/assignments", "/teacher/progress",
  "/teacher/finance", "/teacher/inbox", "/teacher/help", "/account?portal=teacher",
];

for (const path of teacherPaths) {
  test(`guest cannot enter ${path}`, async ({ request, baseURL }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    if (baseURL === "https://liveschool.awexen.com" && response.status() === 401) return;
    expect(response.status()).toBe(307);
    const login = new URL(response.headers().location, baseURL);
    expect(login.origin).toBe(baseURL);
    expect(login.pathname).toBe("/login");
  });
}

test("guest boundary preserves Site Lock and dashboard protection", async ({ request, baseURL }) => {
  if (baseURL === "https://liveschool.awexen.com") {
    expect((await request.get("/", { maxRedirects: 0 })).status()).toBe(401);
  }
  const dashboard = await request.get("/admin", { maxRedirects: 0 });
  if (baseURL === "https://liveschool.awexen.com" && dashboard.status() === 401) return;
  expect(dashboard.status()).toBe(307);
  expect(new URL(dashboard.headers().location, baseURL).pathname).toBe("/login");
});

test("production guest applicant signup fits at 375, 768 and 1440 pixels", async ({ page, baseURL }) => {
  test.skip(baseURL !== "https://liveschool.awexen.com", "Requires the deployed public intake configuration");
  await page.route("**/*", (route) => {
    const request = route.request();
    return isReadOnlyRequest(baseURL, request.url(), request.method())
      ? route.continue() : route.abort();
  });

  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/teachers/apply");
    expect(response?.status(), `HTTP response at ${width}px`).toBe(200);
    await expect(page).toHaveURL(new URL("/teachers/apply", baseURL).href);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const signup = page.locator("main form").filter({ has: page.locator("input[type=email]") });
    await expect(signup.locator("input[type=email]")).toBeVisible();
    await expect(signup.locator("input[name=confirmPassword]")).toBeVisible();
    await expect(signup.locator("iframe, input[name=cf-turnstile-response]")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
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
      const remedialPath = dashboard + "/remedial-classes";
      for (const path of [dashboard, "/messages", remedialPath]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        expect(new URL(page.url()).href, path).toBe(new URL(path, baseURL).href);
        await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      }
      const remedial = page.getByRole("main");
      await expect(remedial.getByRole("heading", { name: "فصول التقوية", exact: true })).toBeVisible();
      await expect(remedial.getByRole("alert")).toHaveCount(0);
      if (["teacher", "student", "parent"].includes(role)) {
        await expect(remedial.getByRole("heading", { name: "إنشاء فصل تقوية", exact: true })).toHaveCount(0);
        await expect(remedial.getByRole("button", { name: "حفظ الفصل", exact: true })).toHaveCount(0);
        await expect(remedial.getByText("جدولة حصة", { exact: true })).toHaveCount(0);
      }
      const approvedClass = process.env.LIVESCHOOL_QA_REMEDIAL_CLASS_ID;
      if (approvedClass && ["owner", "teacher", "student", "parent"].includes(role)) {
        expect(approvedClass).toMatch(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
        const response = await page.goto(remedialPath + "?" + new URLSearchParams({ class: approvedClass }));
        expect(response?.status()).toBe(200);
        const details = remedial.getByRole("region", { name: "تفاصيل الفصل" });
        await expect(details).toBeVisible();
        if (role === "parent") await expect(details.getByRole("button", { name: "محادثة الفصل" })).toHaveCount(0);
      }
      if (role === "owner" || role === "admin") {
        await page.goto("/admin/settings");
        await expect(page).toHaveURL(new URL(role === "owner" ? "/admin/settings" : "/account", baseURL).href);
      }
      if (process.env.LIVESCHOOL_QA_DASHBOARD_UX === "1") {
        await page.goto(dashboard);
        for (const width of [320, 375, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await expect(page.getByLabel(/^الإشعارات/)).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          if (role === "teacher") {
            const trigger = page.getByRole("button", {name:"فتح القائمة"});
            if (width < 1024) await trigger.click();
            const menu = page.getByRole("navigation",{name:"أقسام لوحة المدرس"});
            await expect(menu.getByRole("link")).toHaveCount(12);
            await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
            if (width < 1024) {
              await page.keyboard.press("Escape");
              await expect(trigger).toBeFocused();
            }
          } else if (width < 1024) {
            const trigger = page.getByRole("button", {name:"فتح القائمة"});
            await trigger.click();
            const nav = page.locator("dialog.dashboard-drawer nav");
            await expect(nav).toBeVisible();
            await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
            await page.keyboard.press("Escape");
            await expect(trigger).toBeFocused();
          }
        }
        await expect(page.getByRole("link", { name: "الإشعارات", exact: true })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "تسجيل الخروج", exact: true })).toHaveCount(0);
        if (role === "student") {
          await expect(page.getByRole("link", { name: "المحادثات", exact: true }).first()).toHaveAttribute("href", "/messages");
          await expect(page.getByRole("link", { name: "التقارير", exact: true }).first()).toHaveAttribute("href", "/reports?domain=academic");
          await page.goto("/finance");
          await expect(page).toHaveURL(new URL("/account#payments", baseURL).href);
          await expect(page.getByRole("heading", { name: "المدفوعات", exact: true })).toBeVisible();
          await expect(page.getByRole("heading", { name: "إضافة مستخدم", exact: true })).toHaveCount(0);
        }
        await page.goto("/account");
        await expect(page.getByRole("button", { name: "تسجيل الخروج", exact: true })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });
}
