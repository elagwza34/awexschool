import {expect} from "@playwright/test";
import {sessionTest as test,useProfileScenario} from "./portal-fixtures";
import {startingSessions} from "./legacy-sessions";
const before=process.env.UI_BASELINE==="1";
const folder="docs/mobile-dashboard/evidence/";
for(const role of ["admin","teacher","manager","student","parent","customer_service","support"]){
 const title="Mobile UI "+role;
 startingSessions.set(title,role);
 test(title,async({page})=>{
  test.setTimeout(90000);
  const home="/"+role.replace("_","-");
  const url=role==="admin"?"/admin/people?tab=teacher&view=applications":role==="teacher"?"/teacher/sessions":role==="student"?"/student/attendance":role==="parent"?"/parent/courses":home+"/requests";
  await page.setViewportSize({width:375,height:840});
  await page.goto(url);
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator(".dashboard-header").first()).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({path:folder+role+(before?"-before":"-after")+".png"});
  if(before)return;
  for(const width of [320,375,390,414,768,1024,1440,1920]){
    await page.setViewportSize({width,height:840});
    const logo=page.locator(".dashboard-header img[src='/awex-school-emerald.png']:visible").first();
    await expect(logo).toBeVisible();
    await expect.poll(()=>logo.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const trigger=page.locator(".filter-trigger:visible").first();
    if(width<1024){
      await expect(trigger).toBeVisible();
      await trigger.click();
      const modal=page.locator("dialog.filter-sheet[open]");
      await expect(modal).toBeVisible();
      const commit=modal.getByRole("button",{name:"عرض النتائج"});
      await expect(commit).toBeInViewport();
      const original=page.url();
      if(role==="admin"){
        await modal.getByRole("button",{name:"قيد المراجعة"}).click();
        await expect(modal.getByRole("button",{name:"قيد المراجعة"})).toHaveAttribute("aria-current","page");
      }
      await modal.getByRole("button",{name:"إعادة ضبط"}).click();
      await page.keyboard.press("Escape");
      await expect(modal).toHaveCount(0);
      await expect(trigger).toBeFocused();
      expect(page.url()).toBe(original);
    }else await expect(trigger).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for(const row of await page.locator("[data-scroll-tabs]:visible").all()){
      expect(await row.evaluate(el=>getComputedStyle(el).flexWrap)).toBe("nowrap");
      const active=row.locator('[aria-current]:not([aria-current="false"]),[aria-selected=true],[aria-pressed=true]').first();
      if(await active.isVisible()){
        await expect(active).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
        await expect(active).not.toHaveCSS("box-shadow","none");
      }
    }
  }
  await page.setViewportSize({width:375,height:840});
  const button=page.locator(".filter-trigger:visible").first();
  await button.click();
  const dialog=page.locator("dialog.filter-sheet[open]");
  const submit=dialog.getByRole("button",{name:"عرض النتائج"});
  if(role==="admin"){
    await dialog.getByRole("button",{name:"قيد المراجعة"}).click();
    await page.screenshot({path:folder+"admin-filters.png"});
    await submit.click();
    await expect(page).toHaveURL(/filter=review/);
    await expect(button).toContainText("1");
    await button.click();
    await expect(dialog.getByRole("button",{name:"قيد المراجعة"})).toHaveAttribute("aria-current","page");
    await dialog.getByRole("button",{name:"إعادة ضبط"}).click();
    await submit.click();
    await expect(page).not.toHaveURL(/filter=/);
  }else if(role==="teacher"||role==="student"){
    await dialog.locator('input[type=date]').first().fill("2026-12-19");
    await submit.click();
    await expect(page).toHaveURL(/2026-12-19/);
  }else if(role==="parent"){
    await dialog.locator("select").first().selectOption("past");
    await submit.click();
    await expect(button).toContainText("1");
  }else{
    await dialog.locator("#staff-status").selectOption("resolved");
    await submit.click();
    await expect(page.getByText("لا توجد طلبات مطابقة.",{exact:true})).toBeVisible();
    await button.click();
    await dialog.getByRole("button",{name:"إعادة ضبط"}).click();
    await submit.click();
    await expect(page.getByText("طلب مسند للتجربة",{exact:true}).first()).toBeVisible();
  }
 });
}

for(const scenario of ["complete","legacy"] as const){
 const title="Mobile UI teacher badge "+scenario;
 startingSessions.set(title,"teacher");
 test(title,async({page})=>{
  useProfileScenario(scenario);
  try{
    await page.goto("/account?portal=teacher");
    await expect(page.getByText("الحساب نشط",{exact:true})).toBeVisible();
    await page.getByText("الملف التعليمي وطلبات التعديل",{exact:true}).click();
    await expect(page.getByText(/طلب تعديل الملف قيد المراجعة/)).toBeVisible();
    await expect(page.getByRole("img",{name:"الملف مكتمل"})).toHaveCount(scenario==="complete"?1:0);
    await expect(page.getByText(scenario==="complete"?/5 \/ 5/:/3 \/ 5/)).toBeVisible();
    await page.screenshot({path:folder+"profile-"+scenario+".png"});
  }finally{useProfileScenario(undefined)}
 });
}
