import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { setTimeout } from "node:timers/promises";
import { chromium } from "@playwright/test";
import config from "../playwright.config.ts";

const phase = process.argv[2];
if (phase !== "before" && phase !== "after") throw new Error("Pass before or after");
const directory = "test-results/phase-02-5";
await mkdir(directory, { recursive: true });
const base = "https://127.0.0.1:3143";
const server = spawn(process.execPath, ["scripts/preview-https.mjs"], {
  env: { ...process.env, ...config.webServer.env },
  stdio: "ignore",
});
const browser = await chromium.launch();
const samples = [];
try {
  const probe = await browser.newContext({ ignoreHTTPSErrors: true });
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    ready = await probe.request.get(base).then((response) => response.ok(), () => false);
    if (!ready) await setTimeout(500);
  }
  await probe.close();
  if (!ready) throw new Error("Isolated preview server is unavailable");

  for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920]) {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 900 } });
    try {
      await context.addInitScript(() => {
        window.auditVitals = { lcpMs: 0, cls: 0 };
        new PerformanceObserver((list) => {
          window.auditVitals.lcpMs = Math.round(list.getEntries().at(-1)?.startTime ?? 0);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.auditVitals.cls += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      const page = await context.newPage();
      for (const route of ["/", "/courses", "/stages", "/pricing", "/login", "/register"]) {
        const response = await page.goto(base + route, { waitUntil: "load" });
        if (!response?.ok()) throw new Error(`Failed ${route} at ${width}px`);
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const sample = { width, route, ...await page.evaluate(() => {
          const navigation = performance.getEntriesByType("navigation")[0];
          const resources = performance.getEntriesByType("resource");
          return {
            ...window.auditVitals,
            overflowPx: Math.max(0, document.documentElement.scrollWidth - innerWidth),
            ttfbMs: Math.round(navigation.responseStart),
            fcpMs: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0),
            heroBytes: resources.filter(({ name }) => /\/hero-bg[^/]*\.webp$/.test(name))
              .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
            javascriptBytes: resources.filter(({ name }) => /\.js(?:\?|$)/.test(name))
              .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
            cssBytes: resources.filter(({ name }) => /\.css(?:\?|$)/.test(name))
              .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          };
        }) };
        if (route === "/") {
          const hero = page.locator("#school-platform img[src*='hero-bg']").first();
          await hero.scrollIntoViewIfNeeded();
          await hero.evaluate((image) => image.decode());
          sample.scrolledHeroBytes = await hero.evaluate((image) =>
            performance.getEntriesByName(image.currentSrc)[0]?.encodedBodySize ?? 0);
          if ([320, 1440].includes(width)) {
            await page.screenshot({ path: `${directory}/${phase}-home-${width}.png`, animations: "disabled" });
          }
        }
        samples.push(sample);
      }
    } finally {
      await context.close();
    }
  }
  await writeFile(`${directory}/${phase}.json`, JSON.stringify(samples, null, 2));
  const accessibility = [];
  const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
  for (const width of [320, 1440]) {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 900 } });
    try {
      await context.addInitScript({ path: axe });
      const page = await context.newPage();
      for (const route of ["/", "/courses", "/stages", "/pricing", "/login", "/register"]) {
        await page.goto(base + route, { waitUntil: "load" });
        const violations = await page.evaluate(async () => {
          const result = await window.axe.run({ runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return result.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
        });
        accessibility.push({ width, route, violations });
      }
    } finally {
      await context.close();
    }
  }
  await writeFile(`${directory}/${phase}-accessibility.json`, JSON.stringify(accessibility, null, 2));
  console.log(JSON.stringify({ phase, accessibility: accessibility.map(({ route, width, violations }) => ({
    route, width, rules: violations.map(({ id, targets }) => `${id}:${targets.length}`),
  })) }));
  console.log(JSON.stringify({ phase, samples: samples.length, home: samples.filter(({ route }) => route === "/"), overflow: samples.filter(({ overflowPx }) => overflowPx > 0).map(({ width, route, overflowPx }) => ({ width, route, overflowPx })) }));
} finally {
  await browser.close();
  server.kill();
}
