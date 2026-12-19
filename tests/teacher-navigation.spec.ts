import { expect } from "@playwright/test";
import { sessionTest as test } from "./portal-fixtures";
import AxeBuilder from "@axe-core/playwright";
// Horizontal navigation cases run in teacher-guest-preview.spec.ts using the isolated role session.

test("teacher sections navigate independently and preserve browser history", async ({
  page,
}) => {
  await page.goto("/teacher");
  await expect(
    page.getByRole("link", { name: "مراجعة التسليمات", exact: true }),
  ).toHaveCount(0);
  const nav = page.getByRole("navigation", {
    name: "أقسام لوحة التحكم",
    exact: true,
  });
  await nav.getByRole("link", { name: "مقرراتي", exact: true }).click();
  await expect(page).toHaveURL(/teacher\/courses$/);
  const previews = page.locator("summary").filter({hasText: "قيد المراجعة"});
  await expect(previews).toHaveCount(2);
  for (const index of [0, 1]) {
    await previews.nth(index).click();
    await expect(page.getByRole("heading", { name: "Lesson " + index })).toBeVisible();
  }
  await nav.getByRole("link", { name: "الاختبارات والواجبات", exact: true }).click();
  await expect(page.getByRole("heading", { name: "الواجبات", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "مراجعة التسليمات", exact: true }).click();
  await expect(page.getByText("لا توجد تسليمات متاحة للمراجعة.", {exact:true})).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/teacher\/assignments$/);
  await page.goBack();
  await expect(page).toHaveURL(/teacher\/courses$/);
  await expect(
    nav.getByRole("link", { name: "مقرراتي", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "الجدول والحصص", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "الجدول والحصص", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    nav.getByRole("link", { name: "الجدول والحصص", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("new teacher section pages pass accessibility checks", async ({
  page,
}) => {
  for (const path of [
    "/teacher",
    "/teacher/courses",
    "/teacher/schedule",
    "/teacher/progress",
    "/teacher/reviews",
  ]) {
    await page.goto(path);
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      scan.violations,
      `${path}: ${JSON.stringify(scan.violations.map((v) => v.id))}`,
    ).toEqual([]);
  }
});
