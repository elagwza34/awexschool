import { expect } from "@playwright/test";
import { sessionTest as test } from "./portal-fixtures";

// Weekly responsive journeys use scoped memberships in teacher-guest-preview.spec.ts.

// Detail, filter and date controls run with the same scoped schedule fixture.

test("teacher preview lessons appear only for enrolled courses and overlapping events remain separate", async ({
  page,
}) => {
  await page.goto("/teacher/sessions");
  await page
    .getByLabel("عنوان الحصة", { exact: true })
    .fill("حصة رياضيات على الكالندر");
  await page.getByLabel("تاريخ الحصة", { exact: true }).fill("2026-11-15");
  await page.getByLabel("وقت البداية — القاهرة", { exact: true }).fill("16:30");
  await page
    .getByRole("button", { name: "إنشاء الحصة التجريبية", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page
    .getByLabel("عنوان الحصة", { exact: true })
    .fill("حصة ابتدائي غير مسندة للطالب");
  await page
    .getByLabel("المقرر المسند", { exact: true })
    .selectOption("math-primary-4");
  await page.getByLabel("وقت البداية — القاهرة", { exact: true }).fill("18:00");
  await page
    .getByRole("button", { name: "إنشاء الحصة التجريبية", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page
    .getByLabel("تبديل اللوحة", { exact: true })
    .selectOption("student");
  await page
    .getByRole("navigation", { name: "أقسام لوحة الطالب", exact: true })
    .getByRole("link", { name: "الجدول الأسبوعي", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /^حصة ابتدائي غير مسندة للطالب/ }),
  ).toHaveCount(0);
  const first = await page
    .getByRole("button", { name: /^فكرة جديدة في الرياضيات/ })
    .boundingBox();
  const second = await page
    .getByRole("button", { name: /^حصة رياضيات على الكالندر/ })
    .boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  expect(
    first!.x + first!.width <= second!.x ||
      second!.x + second!.width <= first!.x,
  ).toBe(true);
  await page.getByRole("button", { name: /^حصة رياضيات على الكالندر/ }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "حصة رياضيات على الكالندر",
  );
});
