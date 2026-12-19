import { expect } from "@playwright/test";
import { changeDashboardActor, sessionTest as test } from "./portal-fixtures";

test("shared application style uses small radii and underline navigation across roles", async ({
  page,
}) => {
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const role of [
      "student",
      "teacher",
      "parent",
      "admin",
      "manager",
      "support",
      "customer_service",
    ] as const) {
      await changeDashboardActor(page, role);
      const path = "/" + role.replace("_", "-");
      await page.goto(path);
      await expect(page).toHaveURL("http://127.0.0.1:3101" + path);
      const domain = width >= 1024 && role !== "teacher" && role !== "admin";
      const current = page.locator(`nav a[aria-current="${domain ? "location" : "page"}"][href="${path}"]:visible`);
      await expect(current).toHaveCount(1);
      await expect(current).toBeInViewport();
      const style = await current.evaluate((element) => {
        const value = getComputedStyle(element);
        return {
          radius: value.borderRadius,
          border: value.borderBottomWidth,
          background: value.backgroundColor,
        };
      });
      expect(style.radius).toBe("6px");
      expect(style.border).toBe("0px");
      expect(style.background).toBe(
        role === "admin" && width >= 1024 ? "rgb(4, 120, 87)" : "rgb(233, 238, 235)");
      const card = page.locator(".soft-card").first();
      if (await card.count())
        expect(
          await card.evaluate(
            (element) => getComputedStyle(element).borderRadius,
          ),
        ).toBe("8px");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  for (const role of ["student", "parent"] as const) {
    await changeDashboardActor(page, role);
    await page.goto("/" + role + "/courses");
    const tab = page.locator('nav a[aria-current="page"]:visible');
    await expect(tab).toHaveAttribute("href", "/" + role + "/courses");
    await expect(tab).toHaveCSS("border-radius", "0px");
    await expect(tab).toHaveCSS("border-bottom-width", "2px");
    await expect(tab).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
  await changeDashboardActor(page, "admin");
  await page.goto("/account");
  const button = page.locator("form:has(select[name=role])").getByRole("button", {
    name: "إنشاء الحساب",
    exact: true,
  });
  expect(
    await button.evaluate((element) => getComputedStyle(element).borderRadius),
  ).toBe("6px");
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
