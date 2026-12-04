import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

const catalog = {
  "/rest/v1/subjects": [{ id: "math", name: "الرياضيات" }],
  "/rest/v1/grades": [{ id: "primary-1", name: "الصف الأول", stage_id: "primary", position: 1 }],
};
const applicant = {
  id: "11111111-1111-4111-8111-111111111111", email: "applicant@example.test",
  email_confirmed_at: "2026-11-30T12:00:00Z", aud: "authenticated", role: "authenticated",
  app_metadata: {}, user_metadata: {},
};
const fixtures = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  const responses: Record<string, unknown> = {
    "/auth/v1/user": applicant,
    "/rest/v1/account_roles": [],
    "/rest/v1/profiles": [],
    ...catalog,
  };
  if (request.method === "GET" && Object.hasOwn(responses, path)) {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(responses[path]));
  } else if (request.method === "POST" && path === "/rest/v1/rpc/is_current_teacher_applicant") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end("true");
  } else {
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end("{}");
  }
});

test.skip(({ baseURL }) => baseURL !== "http://127.0.0.1:3101", "Requires the dedicated loopback guest preview");

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    fixtures.once("error", reject);
    fixtures.listen(54321, "127.0.0.1", resolve);
  });
});

test.afterAll(async () => {
  if (fixtures.listening) await new Promise<void>((resolve, reject) => {
    fixtures.close((error) => error ? reject(error) : resolve());
  });
});

for (const width of [375, 768, 1440]) {
  test(`guest applicant signup renders without CAPTCHA at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/teachers/apply");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/teachers\/apply$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "انضم كمدرس" })).toBeVisible();
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveJSProperty("required", true);
    await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toBeVisible();
    await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "تسجيل الدخول", exact: true }).last()).toHaveAttribute("href", "/login?next=%2Fteachers%2Fapply");
    await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("confirmed roleless applicants reach the application even when profile RLS hides the row", async ({ page, baseURL }) => {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: applicant.id, exp: expires, aud: "authenticated" })}.fixture`;
  await page.context().addCookies([{
    name: "sb-127-auth-token",
    value: `base64-${encode({ access_token: token, refresh_token: "fixture", expires_at: expires, user: applicant })}`,
    url: baseURL!, httpOnly: true,
  }]);
  await page.goto("/teachers/apply");
  await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toBeVisible();
  await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toHaveCount(0);
  await expect(page.locator("main input[name=email]")).toHaveCount(0);
  await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تسجيل الخروج" })).toBeVisible();
});

test("teacher application tracking retains its Turnstile action", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.turnstile = {
        render(container, options) {
          container.dataset.fixtureAction = options.action;
          return "tracking-widget";
        },
        remove() {}
      };`,
    }));
  await page.goto("/teachers/track");
  await expect(page.locator('[data-fixture-action="teacher_track"]')).toHaveCount(1);
  await expect(page.locator('input[name="captchaToken"]')).toHaveValue("");
});
