import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

const catalog = {
  "/rest/v1/subjects": [{ id: "math", name: "الرياضيات" }],
  "/rest/v1/grades": [{ id: "primary-1", name: "الصف الأول", stage_id: "primary", position: 1 }],
};
const fixtures = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  if (request.method === "GET" && Object.hasOwn(catalog, path)) {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(catalog[path as keyof typeof catalog]));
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
  test(`guest application renders with the Turnstile integration at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.turnstile = {
          render(container, options) {
            container.dataset.widgetAction = options.action;
            container.dataset.widgetSiteKey = options.sitekey;
            return "preview-widget";
          },
          remove() {}
        };`,
      }));
    const response = await page.goto("/teachers/apply");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/teachers\/apply$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "انضم كمدرس" })).toBeVisible();
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveJSProperty("required", true);
    await expect(page.getByRole("combobox").locator('option[value="math"]')).toHaveText("الرياضيات");
    await expect(page.getByRole("checkbox", { name: "الصف الأول" })).toBeVisible();
    await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toBeVisible();
    await expect(page.locator('[data-widget-action="teacher_apply"]')).toHaveAttribute("data-widget-site-key", "local-preview-site-key");
    await expect(page.locator('input[name="captchaToken"]')).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
