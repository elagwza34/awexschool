import { expect, test } from "@playwright/test";

test("the retired dashboard routes return 404 and the admin portal requires login", async ({ page, request }) => {
  for (const path of ["/owner/permissions", "/owner/settings"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  for (const path of ["/owner", "/admin", "/admin/permissions", "/admin/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  }
});

test("study groups are linked from the desktop header and mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/groups");
  const header = page.locator("[data-home-header]");
  await expect(header.getByRole("link", { name: "المجموعات الدراسية" })).toHaveAttribute("href", "/groups");

  await page.setViewportSize({ width: 375, height: 812 });
  await header.getByRole("button", { name: "فتح القائمة" }).click();
  await expect(header.getByRole("navigation", { name: "التنقل على الهاتف" })
    .getByRole("link", { name: "المجموعات الدراسية" })).toHaveAttribute("href", "/groups");
});

test("the Arabic login and signup flows are usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("تسجيل الدخول");
  const password = page.locator('input[name="password"]');
  await password.fill("not-a-production-password");
  await page.getByRole("button", { name: "إظهار كلمة المرور" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "إخفاء كلمة المرور" }).click();
  await expect(password).toHaveAttribute("type", "password");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await Promise.all([
    page.waitForURL(url => url.pathname === "/register"),
    page.getByRole("link", { name: "تسجيل جديد" }).click(),
  ]);
  const kind = page.getByLabel("نوع الحساب");
  await expect(kind).toBeVisible();
  await expect(kind.locator("option")).toHaveText(["اختر نوع الحساب", "طالب", "ولي أمر"]);
  await kind.selectOption("parent");
  await expect(kind).toHaveValue("parent");
  await kind.selectOption("student");
  await expect(kind).toHaveValue("student");
  await expect(page.getByLabel("تأكيد كلمة المرور")).toHaveAttribute("autocomplete", "new-password");
  await expect(page.getByRole("link", { name: "سجّل الآن", exact: true })).toHaveAttribute("href", "/teachers/apply");
});

test("password recovery accepts a pasted email code and a new password", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  await expect(page.getByRole("button", { name: "إرسال الكود" })).toBeVisible();
  await page.goto("/reset-password?step=code");
  const code = page.getByLabel("كود التفعيل");
  await expect(code).toHaveAttribute("autocomplete", "one-time-code");
  await code.fill("12345678");
  await expect(code).toHaveValue("12345678");
  await expect(page.getByRole("button", { name: "حفظ كلمة المرور الجديدة" })).toBeVisible();
});

test("signup activation without a verification session offers safe recovery", async ({ page }) => {
  await page.goto("/register?message=code");
  await expect(page.getByRole("heading", { name: "تفعيل البريد الإلكتروني", exact: true })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "تسجيل الدخول", exact: true })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "بدء تسجيل جديد", exact: true })).toHaveAttribute("href", "/register");
  await expect(page.getByLabel("كود التفعيل")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "إعادة إرسال الكود" })).toHaveCount(0);
});

test("guest portal redirects do not wait for an unconfigured Supabase service", async ({ page }) => {
  await page.goto("/student", { timeout: 5_000 });
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent$/);
});

test("guest users cannot open legacy portal previews or fictional courses", async ({ page }) => {
  await page.goto("/student/attendance");
  await expect(page).toHaveURL("/login?next=%2Fstudent%2Fattendance");
  const result = await page.goto("/courses/unpublished-verification-course");
  expect(result?.status()).toBe(404);
});

test("the old student profile link redirects to the merged account", async ({ request }) => {
  const response = await request.get("/student/profile", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const destination = new URL(response.headers().location, response.url());
  expect(destination.pathname).toBe("/account");
  expect(destination.searchParams.get("portal")).toBe("student");
});


test("native login submits with the same-origin server action policy", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL,
    ignoreHTTPSErrors: baseURL?.startsWith("https://127.0.0.1:") });
  try {
    const page = await context.newPage();
    await page.goto("/login");
    await page.locator('input[name="email"]').fill("native-login@example.test");
    await page.locator('input[name="password"]').fill("local-test-password");
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/login\?message=unavailable/);
  } finally {
    await context.close();
  }
});

test("keyboard users can skip to public page content at 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/login");
  await page.keyboard.press("Tab");
  const skip = page.locator('a[href="#main-content"]');
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
