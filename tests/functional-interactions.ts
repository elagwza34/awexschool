import {expect} from "@playwright/test";
import {sessionTest as test} from "./portal-fixtures";
import {startingSessions} from "./legacy-sessions";
import {readFileSync} from "node:fs";

const title = "Directory clears pending searches and exports only selected rows";
startingSessions.set(title,"admin");
test(title,async ({page})=>{
  const path="/admin/people?tab=teacher&view=applications";
  await page.goto(path+"&q="+encodeURIComponent("طلب"));
  const search=page.getByRole("searchbox",{name:"البحث في الجدول"});
  await expect(search).toHaveValue("طلب");
  await search.fill("");
  await page.getByRole("button",{name:"قيد المراجعة",exact:true}).click();
  await expect(page).toHaveURL(/filter=review/);
  expect.soft(new URL(page.url()).searchParams.has("q")).toBe(false);
  await page.goto(path);
  const row=page.getByRole("row").filter({hasText:"طلب تجريبي"});
  await expect(page.getByRole("button",{name:"CSV",exact:true})).toBeDisabled();
  await row.getByRole("checkbox").check();
  for(const format of ["CSV","Excel"]){
    const pending=page.waitForEvent("download");
    await page.getByRole("button",{name:format,exact:true}).click();
    const file=await pending;
    expect(file.suggestedFilename()).toMatch(format==="CSV"?/\.csv$/:/\.xml$/);
    const body=readFileSync(await file.path(),"utf8");
    expect(body).toContain("طلب تجريبي");
    expect(body).not.toContain("طلب مقبول");
    if(format==="Excel")expect(await page.evaluate(xml=>new DOMParser().parseFromString(xml,"application/xml").querySelectorAll("Workbook Row").length,body)).toBe(2);
  }
  await row.getByRole("button",{name:"عرض التفاصيل"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row.getByRole("checkbox")).toBeChecked();
  await page.getByRole("checkbox",{name:"تحديد الصفحة للتصدير"}).check();
  await expect(page.locator("tbody input[type=checkbox]:not(:checked)")).toHaveCount(0);
  await page.getByRole("checkbox",{name:"تحديد الصفحة للتصدير"}).uncheck();
  await expect(page.getByRole("button",{name:"Excel",exact:true})).toBeDisabled();
});
const archive = "Family archive reports blocked printing and exports authorized XML";
startingSessions.set(archive,"parent");
test(archive, async ({page})=>{
  await page.route("**/rpc/family_month_archive",route=>route.fulfill({json:[{
    id:"fixture",version:1,previous:null,issued:"2026-12-01T00:00:00Z",
    data:{grades:[{title:"Fixture result",score:7,maximum:10,date:"2026-12-01T00:00:00Z"}],attendance:[]},
  }]}));
  await page.goto("/parent/progress");
  await page.getByRole("button",{name:"عرض الأرشيف",exact:true}).click();
  const section=page.locator("section").filter({has:page.getByRole("heading",{name:"أرشيف النتائج والحضور"})}).last();
  await expect(section.getByText("Fixture result")).toBeVisible();
  const print=section.getByRole("button",{name:"طباعة أو حفظ PDF"});
  await page.evaluate(()=>{window.open=()=>null});
  await print.click();
  await expect.soft(section.getByRole("alert")).toContainText("نافذة الطباعة");
  const pending=page.waitForEvent("download",{timeout:8000});
  await section.getByRole("button",{name:/تنزيل Excel/}).click();
  const file=await pending;
  const xml=readFileSync(await file.path(),"utf8");
  expect(xml).toContain("Fixture result");
  expect(await page.evaluate(body=>new DOMParser().parseFromString(body,"application/xml").querySelectorAll("Workbook Row").length,xml)).toBe(2);
  await expect(section.getByRole("alert")).toHaveCount(0);
});

const video = "Admin video queue retains the deep link on a read failure";
startingSessions.set(video,"admin");
test(video,async ({page})=>{
  await page.goto("/admin");
  const href="/admin/people?tab=teacher&view=reviews#videos";
  await page.locator('a[href="'+href+'"]').first().click();
  await expect(page).toHaveURL(url=>url.pathname+url.search+url.hash===href);
  await expect(page.locator("#videos")).toBeVisible();
  await expect(page.locator("#videos")).toContainText("تعذّر تحميل طلبات الفيديو");
  await page.goBack();
  await expect(page).toHaveURL(/\/admin$/);
});

for (const [role,path] of [
  ["teacher","/account/mfa"],
  ["teacher","/exam-management"],
  ["student","/exams/30000000-0000-4000-8000-000000000002"],
]) {
  const skip="Keyboard skip target on "+path;
  startingSessions.set(skip,role);
  test(skip,async ({page})=>{
    await page.goto(path);
    const link=page.getByRole("link",{name:"انتقل إلى المحتوى",exact:true});
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toHaveCount(1);
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page).toHaveURL(/#main-content$/);
    if(path==="/account/mfa")await expect(page.locator("#main-content")).toBeFocused();
  });
}

const parent="Progress opens the selected child's authorized course card";
startingSessions.set(parent,"parent");
test(parent,async ({page})=>{
  for(const suffix of [1,2]){
    const student="30000000-0000-4000-8000-00000000000"+suffix;
    await page.goto("/parent/progress?student="+student);
    const course=page.getByRole("link",{name:"Progress "+suffix,exact:true});
    const href=await course.getAttribute("href");
    expect(href).toBe("/parent/courses?student="+student+"#course-kindergarten-1-languages-"+suffix);
    await course.click();
    await expect(page).toHaveURL(url=>url.pathname+url.search+url.hash===href);
    await expect(page.locator("#course-kindergarten-1-languages-"+suffix)).toContainText("Learner "+suffix);
    await expect(page.locator("main")).not.toContainText("الطالب: Learner "+(3-suffix));
    await page.goBack();
    await expect(course).toBeVisible();
  }
});

const calendar="Weekly date input waits for hydration under a slow script load";
startingSessions.set(calendar,"student");
test(calendar,async ({page})=>{
  await page.setViewportSize({width:768,height:1000});
  let release!:()=>void;
  const loaded=new Promise<void>(resolve=>{release=resolve});
  await page.route("**/_next/static/**/*.js", async route=>{
    await loaded;
    await route.continue();
  });
  const date=page.getByLabel("انتقل إلى تاريخ",{exact:true});
  try {
    await page.goto("/student/schedule",{waitUntil:"commit"});
    await expect(date).toBeAttached();
    await expect.soft(date).toBeDisabled({timeout:1000});
  } finally {
    release();
  }
  await expect(date).toBeVisible();
  await expect(date).toBeEnabled();
  await date.fill("2027-03-17");
  await expect(date).toHaveValue("2027-03-17");
  await page.getByRole("button",{name:"الأسبوع التالي",exact:true}).click();
  await expect(date).toHaveValue("2027-03-24");
});
