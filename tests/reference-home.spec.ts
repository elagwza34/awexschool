import { expect, test } from "@playwright/test";
import { catalogJourneys } from "./catalog-journeys";

test("the hero leaves its background video paused when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/kit-ready/);
  const motion = page.locator("button[data-film-motion]");
  await expect(motion).toHaveCount(1);
  await expect(motion).toBeHidden();
  const video = page.locator("video[data-film]");
  await expect(video).toHaveJSProperty("paused", true);
  expect(await video.getAttribute("src")).toBeNull();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.getByRole("button", { name: "إيقاف حركة الخلفية" })).toBeVisible();
  await motion.click();
  await expect(motion).toHaveAttribute("aria-pressed", "true");
  await expect(video).toHaveJSProperty("paused", true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(motion).toBeHidden();
  await expect(video).toHaveJSProperty("paused", true);
});

test("a Languages lesson opens from its grade and shows an example and answer", async ({ page }) => {
  await page.goto("/grades/preparatory-2");
  await page.getByRole("tab", { name: "لغات" }).click();
  await page.getByRole("tabpanel").locator('a[href^="/subjects/english"]').click();
  await expect(page).toHaveURL(/track=languages/);
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Telling a Story in Order" })).toBeVisible();
  await page.getByRole("link", { name: "Talking About Experiences" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Talking About Experiences");
  await page.getByRole("link", { name: "شاهد معاينة مجانية" }).click();
  await expect(page).toHaveURL("/lessons/languages-english-preparatory-2-u1-l1");
  await expect(page.getByText("I have visited Aswan.", { exact: false })).toBeVisible();
  const next = page.getByRole("button", { name: "الفكرة التالية" });
  await next.click();
  await next.click();
  await expect(page.getByText("Have you ever visited Luxor?")).toBeVisible();
});

test("mobile visitors can browse the gallery and prepare the WhatsApp trial request", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    window.open = (url) => {
      document.documentElement.dataset.testOpenedUrl = String(url);
      return null;
    };
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/kit-calm/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  await page.locator("#posts [data-lb]").first().click();
  const gallery = page.getByRole("dialog", { name: "معرض الصور" });
  await expect(gallery).toBeVisible();
  const caption = gallery.locator("figcaption");
  const first = await caption.textContent();
  await gallery.getByRole("button", { name: "التالي" }).click();
  await expect(caption).not.toHaveText(first ?? "");
  await page.keyboard.press("Escape");
  await expect(gallery).toBeHidden();

  const form = page.locator("#trial-form");
  await form.locator("button[type=submit]").click();
  await expect(form.getByRole("alert")).toBeVisible();
  await form.locator("[name=parent]").fill("Test Parent");
  await form.locator("[name=phone]").fill("01000000000");
  await form.locator("button[type=submit]").click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-test-opened-url",
    /^https:\/\/wa\.me\/201033150405\?text=.*Test%20Parent.*01000000000/,
  );
  await form.locator("[data-ok-new]").click();
  await expect(form.locator("[name=parent]")).toBeEmpty();
});

catalogJourneys();
