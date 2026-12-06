import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const origin = process.env.QA_ORIGIN ?? "http://127.0.0.1:3000";
const outDir = join(process.cwd(), "test-results", "visual-qa");
mkdirSync(outDir, { recursive: true });

const widths = [375, 768, 1024, 1440];
const results = [];
const consoleErrors = [];

function record(name, pass, detail = "") {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const browser = await chromium.launch();
try {
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(120_000);
    page.on("pageerror", (error) => consoleErrors.push(`${width}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      // Dev-only React eval/CSP notice; React never uses eval in production.
      if (/eval\(\) is not supported in this environment/i.test(text)) return;
      consoleErrors.push(`${width}: ${text}`);
    });

    await page.goto(`${origin}/admin/visual-qa`, { waitUntil: "networkidle", timeout: 120_000 });
    await page.screenshot({ path: join(outDir, `admin-${width}.png`), fullPage: true });

    const rtl = await page.evaluate(() => document.documentElement.dir === "rtl");
    record(`RTL at ${width}`, rtl);

    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    record(`Cairo font at ${width}`, /cairo/i.test(font), font);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    record(`No horizontal overflow at ${width}`, overflow <= 1, `overflow=${overflow}px`);

    const kpiCount = await page.locator("main a.soft-card").count();
    record(`KPI cards at ${width}`, kpiCount === 4, `count=${kpiCount}`);

    const pendingRows = await page.locator('section[aria-labelledby="pending-title"] li').count();
    record(`Pending requests at ${width}`, pendingRows === 4, `count=${pendingRows}`);

    const quickActions = await page.locator('section[aria-labelledby="quick-actions-title"] li').count();
    record(`Quick actions at ${width}`, quickActions === 5, `count=${quickActions}`);

    const notifRows = await page.locator('section[aria-labelledby="notifications-title"] li').count();
    record(`Notifications at ${width}`, notifRows === 4, `count=${notifRows}`);

    const kpiHeights = await page
      .locator("main a.soft-card")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    record(
      `KPI equal heights at ${width}`,
      kpiHeights.length === 4 && Math.max(...kpiHeights) - Math.min(...kpiHeights) <= 2,
      `heights=${kpiHeights.join(",")}`,
    );

    const chartBox = await page.locator("#performance-panel svg").first().boundingBox();
    record(
      `Chart visible at ${width}`,
      Boolean(chartBox && chartBox.width > 0 && chartBox.height > 0),
      chartBox ? `${Math.round(chartBox.width)}x${Math.round(chartBox.height)}` : "none",
    );

    const mgmtCount = await page.locator('section[aria-label="إدارة المنصة"] article').count();
    record(`Management cards at ${width}`, mgmtCount === 6, `count=${mgmtCount}`);

    const activityCount = await page.locator('section[aria-labelledby="activity-title"] li').count();
    record(`Recent activity at ${width}`, activityCount === 5, `count=${activityCount}`);

    const stickyHeader = await page.locator("div.sticky.top-0").count();
    record(`Sticky header at ${width}`, stickyHeader >= 1, `count=${stickyHeader}`);

    if (width >= 1024) {
      const sidebar = await page.getByRole("navigation", { name: "أقسام الإدارة", exact: true }).count();
      record(`Right sidebar at ${width}`, sidebar === 1, `count=${sidebar}`);
      const box = await page.locator("aside.fixed").first().boundingBox();
      const w = box ? Math.round(box.width) : 0;
      record(`Sidebar width ~240px at ${width}`, w >= 220 && w <= 260, `width=${w}`);
    }

    // Keyboard: first Tab focuses the skip link.
    await page.keyboard.press("Tab");
    const skipFocused = await page.locator('a[href="#main-content"]').first().evaluate((el) => el === document.activeElement);
    record(`Keyboard skip link at ${width}`, skipFocused);

    await context.close();
  }

  // Functional: chart tabs + date filter (desktop).
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(120_000);
  await page.goto(`${origin}/admin/visual-qa`, { waitUntil: "networkidle", timeout: 120_000 });

  const tabs = page.getByRole("tab");
  const tabCount = await tabs.count();
  record("Chart tabs count", tabCount === 4, `count=${tabCount}`);
  for (let i = 0; i < tabCount; i += 1) {
    const tab = tabs.nth(i);
    const label = (await tab.textContent())?.trim() ?? "";
    await tab.click();
    const selected = await tab.getAttribute("aria-selected");
    record(`Chart tab "${label}" selects`, selected === "true");
  }

  await page.goto(`${origin}/admin/visual-qa?range=7`, { waitUntil: "networkidle" });
  const select7 = await page.locator('select[name="range"]').inputValue();
  const chart7 = await page.locator("#performance-panel svg").getAttribute("aria-label");
  await page.goto(`${origin}/admin/visual-qa?range=90`, { waitUntil: "networkidle" });
  const select90 = await page.locator('select[name="range"]').inputValue();
  const chart90 = await page.locator("#performance-panel svg").getAttribute("aria-label");
  record("Date filter reflects range=7", select7 === "7", `select=${select7}`);
  record("Date filter reflects range=90", select90 === "90", `select=${select90}`);
  record("Date filter changes chart series", chart7 !== chart90, `7="${chart7}" 90="${chart90}"`);

  // Quick action routes are real.
  const hrefs = await page.locator('section[aria-labelledby="quick-actions-title"] a').evaluateAll((els) =>
    els.map((el) => el.getAttribute("href")),
  );
  record("Quick actions map to routes", hrefs.length === 5 && hrefs.every(Boolean), JSON.stringify(hrefs));

  await context.close();
} finally {
  await browser.close();
}

record("No console/page errors", consoleErrors.length === 0, consoleErrors.slice(0, 5).join(" | "));

const summary = {
  origin,
  widths,
  passed: results.filter((r) => r.pass).length,
  failed: results.filter((r) => !r.pass).length,
  results,
  consoleErrors,
};
writeFileSync(join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.failed} failed. Screenshots + summary in ${outDir}`);
process.exitCode = summary.failed === 0 ? 0 : 1;