import { expect, test } from "@playwright/test";

const reference = "11111111-1111-4111-8111-111111111111";

test("teacher application is public and fails closed without the intake configuration", async ({ page }) => {
  await page.goto("/teachers/apply");

  await expect(page.getByRole("heading", { name: "انضم كمدرس", exact: true })).toBeVisible();
  await expect(page.getByText("تقديم المدرسين غير متاح حاليًا.")).toBeVisible();
  await expect(page.getByLabel("البريد الإلكتروني", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toHaveCount(0);
  await expect(page.getByRole("link",{name:"متابعة طلب تقديم"})).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("dir","rtl");
});

test("legacy application references never enable guest lookup",async({page})=>{
  await page.goto("/teachers/track?reference="+reference);
  await expect(page).not.toHaveURL(/teachers\/track|reference=/);
  await expect(page.getByRole("heading",{name:"متابعة طلب تقديم مدرس"})).toHaveCount(0);
  await expect(page.locator('input[name="reference"]')).toHaveCount(0);
});
