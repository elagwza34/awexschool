import {expect} from "@playwright/test";
import {sessionTest as test} from "./portal-fixtures";
import {startingSessions} from "./legacy-sessions";
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from "node:fs";
import AxeBuilder from "@axe-core/playwright";

const phase=process.env.UX_PHASE==="before"?"before":process.env.UX_PHASE==="tabs"?"tabs":"after";
const root="test-results/ux-"+phase;
const routes=readdirSync("src/app",{recursive:true,encoding:"utf8"}).map(p=>p.replaceAll("\\","/"))
.filter(p=>/^(\(portals\)|account)\/.*page\.tsx$/.test(p)).map(p=>"/"+p.replace("(portals)/","").replace("/page.tsx","")).sort();
const id="30000000-0000-4000-8000-000000000002";
for(const role of ["manager","customer_service","support","student","parent","teacher","admin"]){
 const home="/"+role.replace("_","-"),title="Audit "+role;
 startingSessions.set(title,role);
 test(title,async({page,baseURL})=>{
 test.skip(test.info().project.name!=="legacy-session","Requires dedicated loopback role fixtures");
 test.setTimeout(600000);
 if(baseURL!=="http://127.0.0.1:3101")throw Error("Local only");
 page.setDefaultTimeout(4500);
 mkdirSync(root,{recursive:true});
 const paths=[...routes.filter(p=>p===home||p.startsWith(home+"/")),"/account?portal="+role,"/messages","/notifications"];
 if(role==="admin")paths.push("/owner");
 for(const area of ["content","curricula","users","group-chat","group-requests"])paths.push("/workspace/"+role+"/"+area);
 if(role==="student")paths.push("/exams","/exams/[attempt]","/finance");
 if(role==="teacher")paths.push("/exam-management","/account/teacher","/account/mfa","/account/google");
 if(role==="admin")paths.push("/reports","/finance","/exam-management");
 if(role==="manager")paths.push("/exam-management","/reports","/manager/requests?status=new");
 if(role==="student")paths.push("/student/assessments?assignment=invalid");
 if(role==="parent")paths.push("/finance?tab=orders","/exams");
 if(role==="admin")paths.push(...["teacher","student","parent","teacher&view=applications","teacher&view=reviews"].map(s=>"/admin/people?tab="+s));
 if(phase==="tabs"){
  const previous:{links?:string[]}[]=JSON.parse(readFileSync("test-results/ux-after/"+role+".json","utf8"));
  const destinations=new Set(previous.flatMap(r=>r.links??[]).filter(l=>/^\/(admin\/[-a-z]+|parent\/[-a-z]+|student\/courses|teacher\/sessions|finance|reports|exam-management|exams|messages)\?/.test(l)));
  if(["manager","customer_service"].includes(role))destinations.add("/finance");
  if(["customer_service","support"].includes(role))destinations.add("/reports?domain=operations");
  if(role==="parent")destinations.add("/reports?domain=academic");
  if(role==="student")destinations.add("/exams/20000000-0000-4000-8000-000000000002");
  if(["customer_service","support"].includes(role))destinations.add(home+"/requests");
  paths.splice(0,paths.length,...destinations);
 }
 const results:Record<string,unknown>[]=[];
 let errors:string[]=[];
 page.on("pageerror",err=>errors.push(err.name));
 for(const path of paths){
  errors=[];
  if(results.some(r=>r.path===path))continue;
  const key=role+path.replace(/[^a-z0-9]/gi,"-");
  const row:Record<string,unknown>={role,path,key,errors};
  results.push(row);
  try{
   await page.setViewportSize({width:375,height:850});
   const start=Date.now();
   if(path==="/notifications")await page.goto("about:blank");
   row.status=(await page.goto(path.replace(/\[\w+\]/g,id),{waitUntil:"load",timeout:18000}))?.status();
   if(path==="/notifications")await page.waitForURL(u=>u.pathname==="/account");
   await page.waitForTimeout(280);
   await page.waitForLoadState("load");
   await page.evaluate(()=>document.fonts.ready);
   row.ms=Date.now()-start;
   row.actual=new URL(page.url()).pathname;
   const metrics=[];
   for(const width of [320,375,390,414,768,1024,1440,1920]){
    await page.setViewportSize({width,height:width===768?390:width>800?950:850});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    metrics.push(await page.evaluate(()=>{
     const all=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s)).filter(el=>el.getClientRects().length);
     const tabs=all("[data-scroll-tabs]");
     return {w:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,dir:document.documentElement.dir,
      header:all(".dashboard-header")[0]?.offsetHeight,bell:all('summary[aria-label^="الإشعارات"]').length,
      tabs:tabs.length,bad:tabs.filter(t=>getComputedStyle(t).flexWrap==="wrap"||t.scrollWidth>t.clientWidth&&!["auto","scroll"].includes(getComputedStyle(t).overflowX)).length,
      controls:all("main a,main button,main input,main select,main textarea").length};
    }));
    if(width===375||width===1440)await page.screenshot({path:root+"/"+key+"-"+width+".png",animations:"disabled"});
   }
   row.metrics=metrics;
   row.links=await page.locator("main [data-scroll-tabs] a[href]").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
   if(path===home+"/requests"&&await page.locator("#staff-query").count()){
    await page.setViewportSize({width:375,height:850});
    const reply=page.locator("textarea[name=reply]").first(),search=page.locator("#staff-query");
    const canReply=await reply.count();
    if(canReply)await reply.fill("رد تجريبي محفوظ");
    const start=Date.now();
    await search.fill("لا نتائج هنا");
    await page.getByText("لا توجد طلبات مطابقة.",{exact:true}).waitFor();
    row.filterMs=Date.now()-start;
    await page.screenshot({path:root+"/"+role+"-empty.png"});
    const reset=page.getByRole("button",{name:"مسح عوامل التصفية"});
    row.reset=await reset.count();
    if(row.reset)await reset.click();else await search.fill("");
    if(canReply){
     row.draft=await reply.inputValue();
     await reply.fill("تجربة الإرسال");
     let calls=0;
     await page.route("**/"+role.replace("_","-")+"/requests",async route=>{
      if(route.request().method()!=="POST")return route.continue();
      calls++;
      await new Promise(resolve=>setTimeout(resolve,500));
      await route.abort();
     });
     await page.getByRole("button",{name:"إضافة الرد"}).first().dblclick();
     await page.waitForTimeout(1350);
     row.posts=calls;
     row.recovery=await page.locator("main [role=alert]").allTextContents();
     row.kept=await reply.isVisible()&&await reply.inputValue()==="تجربة الإرسال";
     await page.screenshot({path:root+"/"+role+"-network.png",fullPage:true});
     await page.unroute("**/"+role.replace("_","-")+"/requests");
    }
   }
   row.heading=(await page.locator("h1").allTextContents()).join(" ").slice(0,90);
   row.axe=(await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze()).violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,3).map(n=>[n.html.slice(0,230),n.failureSummary?.slice(-190)])]);
   if(path==="/admin/people?tab=teacher&view=applications"){
    await page.setViewportSize({width:320,height:812});
    const columns=page.locator("summary").filter({hasText:"الأعمدة"});
    await columns.click();
    const panel=columns.locator("+ div");
    const bounds=[];
    for(const width of [320,375,390,414,768,1024,1440,1920]){
     await page.setViewportSize({width,height:width===768?390:812});
     const box=await panel.boundingBox();
     if(!box||box.x<0||box.x+box.width>width)bounds.push(width);
    }
    row.panelOverflow=bounds;
    await page.setViewportSize({width:320,height:812});
    await page.screenshot({path:root+"/columns-open.png"});
    await page.keyboard.press("Escape");
    row.escape=!(await columns.evaluate(el=>el.parentElement?.hasAttribute("open")));
    if(row.escape)await columns.click();
    await page.mouse.click(12,230);
    row.outside=!(await columns.evaluate(el=>el.parentElement?.hasAttribute("open")));
    await page.screenshot({path:root+"/columns.png"});
   }
   if(path==="/teacher/groups"){
    await page.setViewportSize({width:375,height:812});
    const search=page.getByRole("searchbox",{name:"بحث بالمجموعة أو المقرر"});
    await search.fill("لا توجد هذه المجموعة");
    await page.screenshot({path:root+"/groups.png"});
    row.clear=await page.getByRole("button",{name:"مسح عوامل التصفية"}).count();
   }
   if(path==="/parent")row.names=await page.locator("article [data-scroll-tabs] a").evaluateAll(links=>links.map(a=>a.getAttribute("aria-label")));
   if(path==="/teacher")row.shortcuts=await page.locator(".ts-stats a").count();
   if(path===home){
    await page.setViewportSize({width:375,height:850});
    const menu=page.locator('button[aria-label="فتح القائمة"]');
    const journey:unknown[]=[];
    row.journey=journey;
    const start=Date.now();
    await menu.click();
    const drawer=page.locator(".dashboard-drawer[open]");
    await drawer.waitFor();
    journey.push(Date.now()-start);
    await page.keyboard.press("Escape");
    await drawer.waitFor({state:"hidden"});
    journey.push(await menu.evaluate(el=>el===document.activeElement));
    await menu.click();
    const link=drawer.locator("a[href^='"+home+"/']").first();
    journey.push(await link.getAttribute("href"));
    const nav=Date.now();
    await link.click();
    await page.waitForURL(u=>u.pathname!==home);
    journey.push(new URL(page.url()).pathname,Date.now()-nav,await drawer.count());
    await page.keyboard.press("Tab");
   }
  }catch(e){row.failure=String(e).slice(0,230);await page.waitForTimeout(700)}
  writeFileSync(root+"/"+role+".json",JSON.stringify(results));
  expect.soft(row.failure,path).toBeUndefined();
  if(phase!=="before"){
   expect.soft(errors,path).toEqual([]);
   expect.soft(row.axe,path).toEqual([]);
   expect.soft(row.status,path).toBe(200);
   for(const m of row.metrics as {w:number;bad:number;overflow:number;dir:string;header?:number;bell:number}[]??[]){
    expect.soft([m.bad,m.overflow,m.dir],path+" "+m.w).toEqual([0,0,"rtl"]);
    if(m.header)expect.soft([m.bell,m.header],path).toEqual([1,m.w<1024?56:64]);
   }
   if(path===home+"/requests"){
    expect.soft(row.reset).toBe(1);
    if(role!=="manager"){
     expect.soft(row.draft).toBe("رد تجريبي محفوظ");
     expect.soft(row.posts).toBe(1);
     expect.soft(row.kept).toBe(true);
     expect.soft(row.recovery).toContainEqual(expect.stringContaining("تأكيد الحفظ"));
    }
   }
   if(path==="/teacher/groups")expect.soft(row.clear).toBe(1);
   if(path==="/teacher")expect.soft(row.shortcuts).toBe(8);
   if(path==="/parent")expect.soft(row.names).toEqual(expect.arrayContaining([expect.stringContaining("Learner 1"),expect.stringContaining("Learner 2")]));
   if(path==="/admin/people?tab=teacher&view=applications")expect.soft([row.escape,row.outside,row.panelOverflow]).toEqual([true,true,[]]);
  }
 }
 });
}
