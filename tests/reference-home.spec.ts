import { languageCourses } from "../src/features/catalog/language-courses";
import { expect, test } from "@playwright/test";
import { catalogJourneys } from "./catalog-journeys";
import { createServer } from "node:http";
import { catalog } from "./portal-catalog-fixture";

// The legacy public journeys require a populated catalog. No account or mutation endpoints.
const fixture = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  if (request.method !== "GET" || request.headers.apikey !== "liveschool-teacher-guest-preview" ||
      !Object.hasOwn(catalog, path)) {
    response.writeHead(404).end("{}");
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify(catalog[path as keyof typeof catalog]));
});

test.beforeAll(async ({ baseURL }, info) => {
  if (!info.config.configFile?.endsWith("playwright.legacy-catalog.config.ts")) return;
  expect(baseURL).toBe("http://127.0.0.1:3101");
  await new Promise<void>((resolve, reject) => {
    fixture.once("error", reject);
    fixture.listen(54321, "127.0.0.1", resolve);
  });
});
test.afterAll(async () => {
  if (fixture.listening) await new Promise<void>((resolve, reject) => fixture.close(error => error ? reject(error) : resolve()));
});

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

test("Languages grade practice reveals the answer and retired lesson URLs redirect", async ({ page }) => {
  await page.goto("/grades/preparatory-2?demo=1");
  await page.getByRole("tab", { name: "لغات" }).click();
  await page.getByRole("tabpanel").locator('a[href^="/subjects/english"]').click();
  await expect(page).toHaveURL(/grade=preparatory-2&track=languages&demo=1/);
  await expect(page.getByText("Complete: I have … this film. (see)")).toBeVisible();
  const answer = page.getByText("I have seen this film.");
  await expect(answer).toBeHidden();
  await page.getByText("اعرض الإجابة").click();
  await expect(answer).toBeVisible();

  const courses = languageCourses.filter(course => course.gradeId === "preparatory-2");
  expect(courses.map(course => course.title)).toEqual(["Talking About Experiences", "Telling a Story in Order"]);
  const lesson = courses[0].units[0].lessons[0];
  expect(lesson.previewSteps?.[0].example).toContain("I have visited Aswan.");
  expect(lesson.previewSteps?.[2].example).toBe("Have you ever visited Luxor?");
  await page.goto("/lessons/languages-english-preparatory-2-u1-l1");
  await expect(page).toHaveURL(/\/courses$/);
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
