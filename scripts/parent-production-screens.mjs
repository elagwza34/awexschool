import {mkdirSync} from "node:fs";
import AxeBuilder from "@axe-core/playwright";

const origin="https://liveschool.awexen.com";
const routes=["/parent","/parent/children","/parent/courses","/parent/remedial-classes",
  "/parent/schedule","/parent/attendance","/parent/assignments","/parent/progress",
  "/finance","/messages","/parent/help","/account?portal=parent"];

export async function verifyParent(page,student){
  const out="docs/parent-dashboard-v2/screenshots";
  mkdirSync(out,{recursive:true});
  page.setDefaultTimeout(12000);
  let failures=0;
  for(const [index,path] of routes.entries()){
    console.log(index+1,"begin");
    const res=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:45000});
    if(res?.status()!==200 || new URL(page.url()).pathname!==path.split("?")[0]){
      console.log(index+1,"route blocked",res?.status());failures++;continue;
    }
    const main=page.locator("main").first();
    await main.waitFor({timeout:30000});
    if(index===0){
      const options=main.locator('select[name="student"] option:not([disabled])');
      if(await options.count()!==1 || await options.first().getAttribute("value")!==student) throw Error("family scope");
      await main.locator('select[name="student"]').selectOption(student);
      await main.getByRole("button",{name:"عرض",exact:true}).click();
      await page.waitForURL(origin+"/parent?student="+student);
    }
    if(index===1){
      const kind=main.locator('select[name="kind"]');
      await kind.selectOption("new");
      if(await main.locator('input[name="email"]').evaluate(el=>el.validity.valid))throw Error("required field");
      await kind.selectOption("existing");
    }
    if(index===7){
      await main.getByRole("button",{name:"عرض الأرشيف",exact:true}).click();
      await main.getByText("لا توجد نسخة محفوظة لهذا الشهر.",{exact:true}).waitFor();
    }
    const overflow=[];
    for(const width of [375,768,1024,1440,1920]){
      await page.setViewportSize({width,height:960});
      await page.evaluate(()=>document.fonts.ready);
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))overflow.push(width);
      if(width===375){
        const trigger=page.getByRole("button",{name:"فتح القائمة",exact:true});
        if(await trigger.count()===1){
          await trigger.click();
          const drawer=page.locator("dialog.ts-rail[open]");
          await drawer.waitFor({timeout:2500}).catch(async()=>{if(!await drawer.isVisible())await trigger.click();});
          await drawer.waitFor();
          await page.keyboard.press("Escape");
          await page.locator("dialog.ts-rail[open]").waitFor({state:"hidden"});
        }else failures++;
      }
      // Only synthetic sessions. Mask form values and identity fields.
      if(width===375||width===1440)await page.screenshot({
        path:out+"/"+(index+1)+"-"+width+".png",animations:"disabled",
        mask:[page.locator("header a,main select,main input,main bdi,main code,main [data-private],main img")]
      });
    }
    const axe=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
    const errors=await main.getByText(/تعذّر تحميل|تعذر تحميل|حدث خطأ/).count();
    console.log(index+1,"HTTP 200", "overflow",overflow,"load warnings",errors,"axe",axe.violations.map(v=>v.id));
    if(overflow.length||errors||axe.violations.length)failures++;
  }
  console.log("parent screen findings",failures);
  if(failures)process.exitCode=1;
}
