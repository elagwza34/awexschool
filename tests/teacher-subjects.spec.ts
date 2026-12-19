import { expect } from "@playwright/test";
import { sessionTest as test } from "./portal-fixtures";
import {
  courses,
  teachers,
  subjects,
  getTeachersForSubject,
} from "../src/features/catalog/mock-data";

test("each teacher has one subject and every assigned course matches it", () => {
  for (const teacher of teachers)
    expect(subjects.some((subject) => subject.id === teacher.subjectId)).toBe(
      true,
    );
  for (const course of courses) {
    const teacher = teachers.find((item) => item.id === course.teacherId);
    expect(teacher, course.id).toBeDefined();
    expect(teacher!.subjectId, course.id).toBe(course.subjectId);
  }
  expect(getTeachersForSubject("math").map((teacher) => teacher.id)).toEqual([
    "ahmed-hassan",
    "mahmoud-samir",
  ]);
});

test("subject page lists multiple teachers and does not mix unrelated subjects", async ({
  page,
}) => {
  await page.goto("/subjects/math");
  await expect(
    page.getByRole("heading", { name: "أ. أحمد حسن", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "أ. محمود سمير", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "أ. عمر سالم", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: /أ\. محمود سمير/ }).click();
  // The public profile shows the approved biography only. No course may be attributed to it.
  await expect(page).toHaveURL(/\/teachers\/[a-f0-9-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("محمود سمير");
  await expect(page.locator('main a[href^="/courses/"]')).toHaveCount(0);
  await page.goto("/courses/physics-secondary-2");
  await expect(
    page.getByRole("link", { name: /خالد إبراهيم/ }),
  ).toHaveAttribute("href", /^\/teachers\/[a-f0-9-]{36}$/);
  await page.getByRole("link", { name: /خالد إبراهيم/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("خالد إبراهيم");
});

// Responsive directory and subject card cases run with seeded profiles in teacher-guest-preview.spec.ts.

test("the same teacher portrait is reused across public and dashboard views", async ({ page }) => {
  const paths = [
    "/", "/subjects/math", "/courses", "/courses/math-prep-1",
    "/teachers/ahmed-hassan", "/teacher/profile", "/student/chat",
  ];
  for (const path of paths) {
    await page.goto(path);
    const portrait = page.locator('main img[src="/teachers/ahmed-hassan.webp"]:visible').first();
    await expect(portrait).toBeVisible();
    await portrait.scrollIntoViewIfNeeded();
    await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
});

test("profile subject changes cannot contradict existing teaching assignments", async ({
  page,
}) => {
  await page.goto("/teacher/profile");
  const specialization = page.getByLabel("التخصص الأساسي", { exact: true });
  await expect(specialization).not.toHaveAttribute("multiple", "");
  await specialization.selectOption("science");
  await page
    .getByRole("button", { name: "حفظ الملف في المعاينة", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "كل مدرس مرتبط بمادة واحدة",
  );
  await page
    .getByRole("button", { name: "إلغاء التعديلات", exact: true })
    .click();
  await expect(specialization).toHaveValue("math");
});
