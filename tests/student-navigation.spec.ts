import { expect } from "@playwright/test";
import { sessionTest as test } from "./portal-fixtures";
import AxeBuilder from "@axe-core/playwright";
import { defaultPermission, permissionSections } from "../src/dashboards/shared/permissions";

const studentSections = permissionSections("student").filter(({ id }) => defaultPermission("student", `page:${id}`));

test("student links, browser history and section-only content work", async ({
  page,
}) => {
  await page.goto("/student");
  const nav = page.getByRole("navigation", { name: "أقسام لوحة الطالب" });
  await expect(
    page.getByRole("heading", { name: "خطواتك خلال الأسبوع", exact: true }),
  ).toHaveCount(0);
  await nav.getByRole("link", { name: "مقرراتي", exact: true }).click();
  await expect(page).toHaveURL(/student\/courses$/);
  await expect(page.locator("article")).toHaveCount(3);
  await nav.getByRole("link", { name: "التقدّم والنشاط", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "خطواتك خلال الأسبوع", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "كالندر الحصص", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("فترة النشاط").selectOption("previous");
  await page.goBack();
  await expect(page).toHaveURL(/student\/courses$/);
  await expect(
    nav.getByRole("link", { name: "مقرراتي", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "الجدول الأسبوعي", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "كالندر الحصص", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "الجدول الأسبوعي",
  );
});

test("student page accessibility remains valid", async ({ page }) => {
  for (const section of studentSections) {
    await page.goto(section.href);
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      scan.violations,
      `${section.href}: ${JSON.stringify(scan.violations.map((v) => v.id))}`,
    ).toEqual([]);
  }
});
