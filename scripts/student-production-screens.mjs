import {mkdirSync} from "node:fs";

const sections=["/student","/student/courses","/student/groups","/student/remedial-classes",
  "/student/schedule","/student/attendance","/student/assessments","/student/reports",
  "/messages","/student/support","/student/subscriptions","/account?portal=student"];

export async function verifyStudent(page,run,observe) {
  const origin="https://liveschool.awexen.com";
  const folder="test-results/student-production-"+run;
  mkdirSync(folder,{recursive:false});
  for(const [index,path] of sections.entries()){
    const response=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:45000});
    if(response?.status()!==200||page.url()!==origin+path){
      observe("route "+path+" status "+response?.status(),false);
      continue;
    }
    await page.locator("header.ts-bar").first().waitFor({timeout:15000});
    await page.evaluate(()=>document.fonts.ready);
    const alerts=await page.locator('[role="alert"]:visible').count();
    const visible=await page.locator('main [role="alert"]:visible').evaluateAll(nodes=>nodes.filter(node=>node.textContent?.trim()).length);
    console.log(path,"alerts",alerts,"content warnings",visible);
    if(path==="/student"){
      const card=page.locator('main a[href="/student/attendance"]').filter({hasText:"الحضور"});
      observe("home empty official rate",await card.getByText("غير متاح",{exact:true}).first().isVisible());
      observe("student navigation excludes privileged links",await page.locator('a[href^="/admin"],a[href^="/owner"]').count()===0);
    }
    if(path==="/account?portal=student"){
      const control=page.getByText("طلب تعديل الاسم والصف",{exact:true});
      const preview=await control.click({timeout:6000}).then(async()=>{
        const form=control.locator("..").locator("form");
        await form.locator('input[name="name"]').fill("QA STUDENT",{timeout:3000});
        await form.locator('input[name="official"]').fill("QA OFFICIAL",{timeout:3000});
        return (await form.locator('select[name="grade"] option').count())>1;
      }).catch(()=>false);
      observe("student profile draft with grades",preview);
    }
    for(const width of [375,768,1024,1440]){
      await page.setViewportSize({width,height:940});
      await page.waitForTimeout(260);
      const ok=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
        getComputedStyle(document.body).direction==="rtl"&&!!document.querySelector("h1"));
      observe(path+" RTL width heading "+width,ok);
      if(!["/student/courses","/student/subscriptions","/account?portal=student"].includes(path))continue;
      await page.screenshot({path:folder+"/"+String(index+1).padStart(2,"0")+"-"+width+".png",
        fullPage:true,animations:"disabled",mask:[page.getByText(/@example\.com/i),page.locator("input,textarea")]});
    }
    if(path==="/messages"){
      const archive=page.getByRole("button",{name:"الأرشيف",exact:true});
      const pressed=await archive.click({timeout:6000}).then(async()=>{
        await page.waitForSelector('button[aria-pressed="true"]:text-is("الأرشيف")',{timeout:3000});
        return true;
      }).catch(()=>false);
      observe("switch to private archive",pressed);
    }
    if(path==="/student/support"){
      const title=page.locator('input[name="title"]').first();
      const filled=await title.fill("QA-"+run,{timeout:6000}).then(()=>title.inputValue()).catch(()=>null);
      observe("support draft without sending",filled==="QA-"+run);
    }
    if(path==="/student/courses"){
      await page.getByRole("link",{name:"السابقة",exact:true}).click();
      await page.waitForURL("**/student/courses?view=previous");
      observe("course history",await page.getByText("لا توجد اشتراكات دراسية منتهية.").isVisible());
    }
    if(path==="/student/groups"){
      await page.locator('a[href="/student/groups?view=table"]').first().click();
      await page.waitForURL("**/student/groups?view=table");
      observe("group table",await page.getByText("عرض البطاقات").first().isVisible());
    }
    if(path==="/student/attendance"){
      await page.locator('input[name="from"]').fill("2026-01-01");
      await page.getByRole("button",{name:/تصفية السجلات/}).click();
      await page.waitForURL(/attendance\?from=2026-01-01/);
      observe("attendance filter",(await page.locator('input[name="from"]').inputValue())==="2026-01-01");
    }
  }
}
