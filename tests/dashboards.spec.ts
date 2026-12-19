import { expect } from "@playwright/test";
import { changeDashboardActor, sessionTest as test } from "./portal-fixtures";
import AxeBuilder from "@axe-core/playwright";
import { courses } from "../src/features/catalog/mock-data";

const roles = ["student", "teacher", "parent", "admin"];

test("student top navigation, role switch, notifications and public links work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/student");
  await expect(
    page.getByRole("button", { name: "فتح قائمة اللوحة" }),
  ).toHaveCount(0);
  await expect(page.locator("aside")).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "أقسام لوحة التحكم", exact: true });
  await nav.getByRole("link", { name: "مقرراتي", exact: true }).click();
  await expect(page).toHaveURL(/student\/courses$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("مقرراتي");
  const bell = page.locator('summary[aria-label^="الإشعارات"]');
  await expect(bell).toHaveCount(1);
  await bell.click();
  await expect(page.getByText("لا توجد إشعارات.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  await expect(page.getByText("لا توجد إشعارات.", { exact: true })).toBeHidden();
  await expect(page.getByLabel("تبديل اللوحة", { exact: true })).toHaveCount(0);
  await page.goto("/teacher");
  await expect(page).not.toHaveURL(/\/teacher$/);
  await changeDashboardActor(page, "teacher");
  await page.goto("/teacher");
  await expect(page).toHaveURL(/\/teacher$/);
  await nav.getByRole("link", { name: "مقرراتي", exact: true }).click();
  await expect(page).toHaveURL(/\/teacher\/courses$/);
  await page.locator("summary").filter({ hasText: "Course 0" }).click();
  await expect(page.getByRole("heading", { name: "Lesson 0" })).toBeVisible();
  await page.goto("/subjects/math");
  await expect(page.getByRole("heading", { name: /الرياضيات/ }).first()).toBeVisible();
});

test("parent child selection changes courses, metrics and activity", async ({
  page,
}) => {
  await page.goto("/parent/courses");
  await page.getByRole("link", { name: /يوسف أحمد/ }).click();
  await expect(
    page.getByRole("heading", { name: "خطوات يوسف أحمد في المقررات" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "كل الأبناء", exact: true }).click();
  await page.getByRole("link", { name: /سلمى أحمد/ }).click();
  await expect(
    page.getByRole("heading", { name: "خطوات سلمى أحمد في المقررات" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "أصدقاء الأرقام", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "الرياضيات.. افهمها بطريقتك" }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "أقسام لوحة ولي الأمر" })
    .getByRole("link", { name: "التقدّم والنشاط", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "وقت تعلّم سلمى أحمد" }),
  ).toBeVisible();
  await page.getByLabel("فترة النشاط").selectOption("previous");
  await expect(page.getByLabel("فترة النشاط")).toHaveValue("previous");
});

test("admin search, content tabs and demo actions remain local", async ({
  page,
}) => {
  await page.goto("/admin/users");
  await expect(page.getByRole("tab")).toHaveText([
    "طالب",
    "ولي أمر",
    "مدرس",
    "إدارة",
  ]);
  const posts: string[] = [];
  const external: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") posts.push(req.url());
    if (!req.url().startsWith("http://127.0.0.1:3100"))
      external.push(req.url());
  });
  await page.getByLabel("ابحث في مستخدمي المعاينة").fill("سلمى");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "عرض", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("لا يوجد حساب حقيقي");
  await page.keyboard.press("Escape");
  for (const [role, count, person] of [
    ["طالب", 3, "يوسف أحمد"],
    ["ولي أمر", 1, "أحمد محمود"],
    ["مدرس", 6, "أحمد حسن"],
    ["إدارة", 1, "سارة علي"],
  ] as const) {
    await page.getByRole("tab", { name: role, exact: true }).click();
    if (role === "طالب")
      await page.getByLabel("ابحث في مستخدمي المعاينة").fill("");
    await expect(page.locator("tbody tr")).toHaveCount(count);
    await expect(page.locator("tbody")).toContainText(person);
  }
  await expect(
    page.getByRole("tab", { name: "مراجعة المحتوى", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "إضافة مستخدم", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("بانتظار المراجعة");
  await page.keyboard.press("Escape");
  await page
    .getByRole("navigation", { name: "أقسام لوحة الإدارة", exact: true })
    .getByRole("link", { name: "إدارة المحتوى", exact: true })
    .click();
  await expect(page).toHaveURL(/admin\/content/);
  await expect(page.locator("article[data-content-id]")).toHaveCount(courses.length);
  await page.getByLabel("حالة المحتوى", { exact: true }).selectOption("review");
  await expect(page.locator("article[data-content-id]")).toHaveCount(0);
  await expect(page.getByLabel("ابحث في مستخدمي المعاينة")).toHaveCount(0);
  expect(posts).toEqual([]);
  expect(external).toEqual([]);
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
});

test("all dashboard roles pass automated accessibility checks", async ({
  page,
}) => {
  for (const role of roles) {
    await page.goto(`/${role}`);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations,
      `${role}: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))}`,
    ).toEqual([]);
  }
});
