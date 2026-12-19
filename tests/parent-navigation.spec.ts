import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { parentSections } from "../src/dashboards/parent/components/parent-navigation";

// The three responsive journeys run in teacher-guest-preview.spec.ts with two linked learners.

test("parent routes render directly and pass accessibility checks", async ({
  page,
}) => {
  for (const href of [
    ...parentSections.map((section) => section.href),
    "/parent/courses/youssef",
    "/parent/courses/salma",
  ]) {
    expect((await page.goto(href))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  const response = await page.request.get("/parent/courses/unknown-child", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const destination = new URL(response.headers().location!, response.url());
  expect(destination.pathname).toBe("/account");
  expect(destination.searchParams.get("message")).toBe("section-unavailable");
  expect(destination.searchParams.get("portal")).toBe("parent");
});
