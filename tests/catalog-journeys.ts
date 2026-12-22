import { expect, test } from "@playwright/test";
import { grades, subjects } from "../src/features/catalog/mock-data";

export function catalogJourneys() {
  test("public navigation preserves stage context and guests must sign in for the student portal", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/stages/primary");
    const banner = page.getByRole("banner");
    await expect(banner).toHaveCount(1);
    const nav = banner.getByRole("navigation", { name: "التنقل الرئيسي" });
    await expect(nav.getByRole("link", { name: "المراحل الدراسية" })).toHaveAttribute("aria-current", "page");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(banner.getByRole("link", { name: "تسجيل الدخول" })).toHaveAttribute("href", "/login");
    await banner.getByRole("link", { name: "احجز حصة مجانية" }).click();
    await expect(page).toHaveURL("/#trial");
    await expect(page.locator("html")).toHaveClass(/kit-ready/);
    await expect(page.locator("#trial")).toBeInViewport();
    await page.goto("/student");
    await expect(page).toHaveURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/student");
  });
  test("the landing page keeps its scroll scenes and Home 2 keeps the original catalog", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/kit-ready/);
    await expect(page.locator("[data-clock] b").first()).toHaveText(/^\d{2}:\d{2}$/);
    await expect(page.locator("[data-onair]").locator("xpath=../..")).toHaveClass(/pin-spacer/);
    await expect(page.locator("#school-stages")).toHaveClass(/kit-hpin/);
    await expect(page.locator("#school-stages article")).toHaveCount(5);
    await expect(page.locator("#contact")).toBeVisible();
    await expect(page.locator("#trial")).toBeVisible();
    await expect(page.locator("#trial-form")).toHaveAttribute("data-wa", "201092400443");
    await expect(page.locator("#contact a[href^='tel:'] bdi")).toHaveText(["01092400443", "01202920009"]);
    await expect(page.locator("#contact a[href='mailto:info@awexen.com']")).toBeVisible();
    await expect(page.locator("#school-stages img[src^='/school-home/img/awex-']")).toHaveCount(5);
    if (process.env.LIVESCHOOL_HOME_CATALOG === "true") {
      await expect(page.locator("#school-platform #home-title")).toBeVisible();
    } else {
      await expect(page.locator("#school-platform")).toHaveCount(0);
      await expect(page.locator("#home-title")).toHaveCount(0);
    }
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.locator("header").getByRole("link", { name: "واتساب" })).toHaveCount(0);
    await expect(page.locator("footer").getByRole("link", { name: "واتساب" })).toHaveAttribute("href", "https://wa.me/201092400443");
    await page.goto("/home-2");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("فاهمها");
    await expect(page.locator("#school-platform section")).toHaveCount(6);
    await expect(page.locator("#find-grade select")).toHaveCount(2);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "فتح القائمة" }).click();
    await expect(page.locator("#mobile-navigation").getByRole("link", { name: "واتساب" })).toHaveCount(0);
  });
  test("every grade provides Arabic and Languages tracks", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const grade of grades) {
      await page.goto(`/grades/${grade.id}`);
      const arabic = page.getByRole("tab", { name: "عربي", exact: true });
      const languages = page.getByRole("tab", { name: "لغات", exact: true });
      await expect(arabic).toHaveAttribute("aria-selected", "true");
      await arabic.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(languages).toHaveAttribute("aria-selected", "true");
      const panel = page.getByRole("tabpanel");
      await expect(panel.locator('a[href^="/courses/"]')).toHaveCount(0);
      await expect(panel.locator('a[href^="/subjects/"]')).toHaveCount(1);
      await expect(panel.locator("a")).toHaveAttribute("href", "/subjects/math?grade=" + grade.id + "&track=languages");
      await arabic.click();
      await expect(panel.locator('a[href^="/courses/"]')).toHaveCount(0);
      if (grade.id === "primary-4") {
        await panel.locator('a[href^="/subjects/"]').click();
        await expect(page.getByText("أصدقاء الأرقام").first()).toBeVisible();
      }
    }
  });
  test("trial exercises cover every grade and subject without enrollment", async ({page}) => {
    test.setTimeout(180_000);
    await page.setViewportSize({width:375,height:812});
    for (const grade of grades) {
      await page.goto("/grades/" + grade.id + "?demo=1");
      const panel = page.getByRole("tabpanel");
      await expect(panel.locator('a[href^="/subjects/"]')).toHaveCount(subjects.length);
      await page.getByRole("tab",{name:"لغات"}).click();
      await expect(panel.locator('a[href^="/subjects/"]')).toHaveCount(subjects.length);
      await expect(panel.locator('a[href^="/courses/"]')).toHaveCount(0);
      for (const subject of subjects) {
        await panel.locator('a[href^="/subjects/' + subject.id + '?"]').click();
        await expect(page.getByRole("heading",{level:1})).toHaveText(subject.name);
        await page.getByText("اعرض الإجابة").click();
        await expect(page.locator("main details p")).toHaveText(/\S/);
        await page.getByText("العودة لمواد",{exact:false}).click();
        await expect(page.getByRole("tab",{name:"لغات"})).toHaveAttribute("aria-selected","true");
      }
    }
  });
  test("each school stage card opens its academic years", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 812 });
    const stageYears = [
      ["kindergarten", 2],
      ["primary", 6],
      ["preparatory", 3],
      ["secondary", 3],
    ] as const;

    for (const [stage, years] of stageYears) {
      await page.goto("/");
      await page.locator(`#school-stages a[href="/stages/${stage}"]`).click();
      await expect(page).toHaveURL(`/stages/${stage}`);
      const yearLinks = page.locator(`main a[href^="/grades/${stage}-"]`);
      await expect(yearLinks).toHaveCount(years);
      await yearLinks.first().click();
      await expect(page).toHaveURL(`/grades/${stage}-1`);
    }
  });
  test("the stages page links its languages card to the filtered catalog", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/stages");
    const card = page.getByRole("link", { name: /كورسات اللغات/ });
    await card.locator("img").scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await card.click();
    await expect(page).toHaveURL("/courses?track=languages");
    await expect(page.getByRole("heading", { name: "المقررات الدراسية", level: 1 })).toBeVisible();
    const track = page.locator('select[name="track"]');
    await expect(track).toHaveValue("languages");
    const links = page.locator('main a[href^="/courses/"]');
    const found = new Set<string>();
    const expected = grades.flatMap(grade => [1, 2].map(i => "/courses/" + grade.id + "-languages-" + i));
    for (let n = 1; n <= Math.ceil(expected.length / 12); n++) {
      await expect(links).toHaveCount(Math.min(12, expected.length - found.size));
      for (const href of await links.evaluateAll(nodes => nodes.map(node => node.getAttribute("href")!))) {
        expect(found.has(href)).toBe(false);
        found.add(href);
      }
      if (found.size < expected.length) {
        await page.getByRole("link", { name: "التالي" }).click();
        await expect(page).toHaveURL(url => url.searchParams.get("page") === String(n + 1) && url.searchParams.get("track") === "languages");
      }
    }
    expect([...found].sort()).toEqual(expected.sort());
    await page.locator('select[name="grade"]').selectOption("preparatory-2");
    await page.getByRole("button", { name: "بحث", exact: true }).click();
    await expect(page).toHaveURL(url => url.searchParams.get("track") === "languages" &&
      url.searchParams.get("grade") === "preparatory-2" && !url.searchParams.has("page"));
    await expect(links).toHaveCount(2);
    await expect(page.locator('main a[href^="/courses/preparatory-2-languages-"]')).toHaveCount(2);
  });
}
