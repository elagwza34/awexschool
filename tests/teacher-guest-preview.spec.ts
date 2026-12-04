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
  test(`guest application and code step render at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/teachers/apply");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/teachers\/apply$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "انضم كمدرس" })).toBeVisible();
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveJSProperty("required", true);
    await expect(page.getByRole("combobox").locator('option[value="math"]')).toHaveText("الرياضيات");
    await expect(page.getByRole("checkbox", { name: "الصف الأول" })).toBeVisible();
    await expect(page.getByRole("button", { name: "إرسال كود التحقق" })).toBeVisible();
    await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.goto("/teachers/apply?verify=1");
    await expect(page.getByRole("link", { name: "بدء طلب جديد" })).toBeVisible();
    await expect(page.getByLabel("كود التحقق")).toHaveCount(0);
    await page.context().addCookies([{
      name: "liveschool-teacher-application", value: "11111111-1111-4111-8111-111111111111",
      url: baseURL!, httpOnly: true,
    }]);
    await page.reload();
    await expect(page.getByLabel("كود التحقق")).toHaveAttribute("autocomplete", "one-time-code");
    await expect(page.getByRole("button", { name: "إعادة إرسال الكود" })).toBeVisible();
    await expect(page.locator('input[name="email"], input[name="challenge"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
