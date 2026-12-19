import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

export const widths = [320, 375, 390, 768, 1024, 1440];

export async function observe(page: Page, root: string, stage: string, recordId = "30000000-0000-4000-8000-000000000002") {
  if (!["before", "after"].includes(stage)) throw Error("Unknown evidence stage");
  const folder = process.env.LIVESCHOOL_TEACHER_CAPTURE === "1"
    ? "docs/master-implementation/teacher-readiness" : process.env.LIVESCHOOL_PHASE_TWO_CAPTURE === "1"
    ? "docs/master-implementation/phase-2/screens" : (process.env.LIVESCHOOL_MASTER_CAPTURE === "1"
    ? "docs/master-implementation/evidence/" : "docs/audits/dashboard-ux-logic/evidence/") + stage;
  mkdirSync(folder, { recursive: true });
  const routes: string[] = Object.values(JSON.parse(readFileSync(".next/app-path-routes-manifest.json", "utf8")));
  const paths = routes.filter(p => (p === root || p.startsWith(root + "/")) && p !== "/admin/visual-qa").sort();
  const results = [];
  for (const route of paths) {
    const target = route.replace(/\[\w+\]/g, recordId);
    const errors: string[] = [];
    const handler = (err: Error) => errors.push(err.name);
    page.on("pageerror", handler);
    try {
      await page.setViewportSize({ width: 375, height: 900 });
      const response = await page.goto(target, { timeout: 14000, waitUntil: "domcontentloaded" });
      if (route === "/teacher/chat" || route === "/teacher/admin-chat") {
        await page.waitForURL(url => url.pathname === "/messages");
      }
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      const summary = await page.evaluate(() => {
        const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
        const links = (s: string) => [...new Set(all(s).map(el => el.getAttribute("href")?.split("?")[0]).filter(Boolean))];
        return {
          path: location.pathname, title: all("main h1").map(el => el.innerText).join(" / ").slice(0,120),
          inputs: [...new Set(all("main input:not([type=hidden]),main select,main textarea")
            .map(el => el.getAttribute("name") || el.getAttribute("type") || el.tagName.toLowerCase()))],
          pagination: all('main a[href*="page="], main button').filter(el => el.matches('a[href*="page="]') ||
            /^(التالي|السابق)$/.test(el.innerText.trim())).length,
          details: all("main details,main [aria-haspopup=dialog]").length,
          empty: all("main p").some(el => /لا توجد|لا يوجد|مفيش|لم تُنشئ/.test(el.innerText)),
          main: all("main").length, nav: links("nav a"), links: links("main a"),
          buttons: [...new Set(all("main button,main summary").map(el => el.innerText.trim().slice(0,45)).filter(Boolean))],
          controls: ["form","table","dialog,[role=dialog]","input,select,textarea","[role=tab]","[role=alert]"].map(s=>all(s).length),
          alerts: all('main [role=alert]').map(el => el.innerText.slice(0,100)),
        };
      });
      const layouts = [];
      const axe = [];
      for (const width of widths) {
        await page.setViewportSize({width,height:900});
        const metrics = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          dir: document.dir, horizontal: Array.from(document.querySelectorAll("main *")).filter(el =>
            el.scrollWidth > el.clientWidth+1 && getComputedStyle(el).overflowX === "auto").length
        }));
        layouts.push({ viewport:width, ...metrics });
        if ((route === root || process.env.LIVESCHOOL_UX_ALL_AXE === "1") && [375,1440].includes(width)) {
          if (route === root) await page.screenshot({path: folder + root + "-" + width + ".png", animations:"disabled"});
          const result = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
          axe.push({width, violations:result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))});
        }
      }
      results.push({route, target, status:response?.status(), ...summary, layouts, axe, errors});
    } catch (error) {
      results.push({route, failure: String(error).split("\n")[0].slice(0,140)});
    } finally {
      page.off("pageerror",handler);
    }
    writeFileSync(folder + root + ".json", JSON.stringify(results,null,2)+"\n");
  }
  const incomplete = results.filter(row => !("layouts" in row) || row.status !== 200 || row.layouts?.length !== widths.length);
  if (incomplete.length) throw Error("Incomplete observations: " + incomplete.map(row => row.route).join(", "));
}
