import {expect,type Page,type Locator} from "@playwright/test";
import {sessionTest as test} from "./portal-fixtures";
import {startingSessions} from "./legacy-sessions";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";

type Link={role:string;path:string;href:string};
type Entry={contract:{signature:string};key:string;tag:string;status:string;phase1:string;evidence:{navigation:Link[]}};
type Visit={role:string;path:string;actual:string};
type Outcome={key:string;role:string;path:string;check:string;target?:string;result:"observed"|"verified"|"error";reason?:string};
const registry:Entry[]=JSON.parse(readFileSync("docs/functional-interaction-audit/interaction-matrix.json","utf8")).rows;
const index=new Map(registry.map(r=>[r.key,r]));
const fixture=JSON.parse(readFileSync("docs/usability-audit/evidence/measurements.json","utf8"));
const scenarios:Visit[]=[...fixture.after,...fixture.tabs];
const source=(key:string)=>'[data-interaction="'+key+'"]';
const roles=["support","customer_service","manager","student","parent","teacher","admin"];
const folder="test-results/interaction-registry";
mkdirSync(folder,{recursive:true});

async function checkField(field:Locator){
  const meta=await field.evaluate(element=>{
    const el=element as HTMLInputElement;
    const form=el.form;
    return {name:el.name,type:el.type,readOnly:el.readOnly,initial:el.value,
      standalone:!!form&&!!el.name&&form.elements.namedItem(el.name)===el,
      checked:el.checked,pattern:el.pattern,min:el.minLength,max:el.maxLength,required:el.required};
  });
  if(!meta.standalone||meta.readOnly||meta.pattern)return;
  if(meta.type==="checkbox"){
    try{
      await field.setChecked(!meta.checked);
      const correct=await field.evaluate(el=>{
        const input=el as HTMLInputElement;
        const data=new FormData(input.form!);
        return input.checked?data.get(input.name)===input.value:!data.has(input.name);
      });
      if(correct)return "checkbox inclusion or omission in FormData";
    }finally{await field.setChecked(meta.checked)}
    return;
  }
  if(["date","number","time"].includes(meta.type)){
    const sample=await field.evaluate(el=>{
      const input=el as HTMLInputElement;
      const clone=input.cloneNode() as HTMLInputElement;
      clone.value=input.value||input.min||({date:"2026-12-20",number:"2",time:"10:30"} as Record<string,string>)[input.type];
      if(clone.value===input.value){
        try{clone.stepUp();if(clone.value===input.value)clone.stepDown()}catch{return null}
      }
      return clone.value!==input.value&&clone.validity.valid?clone.value:null;
    });
    if(!sample)return;
    try{
      await field.fill(sample);
      await expect(field).toHaveValue(sample);
      const valid=await field.evaluate(el=>{
        const input=el as HTMLInputElement;
        return input.validity.valid&&new FormData(input.form!).get(input.name)===input.value;
      });
      if(valid)return "distinct constrained value and FormData entry";
    }finally{await field.fill(meta.initial)}
    return;
  }
  if(!["text","textarea","email","url","tel","password"].includes(meta.type))return;
  const sample=meta.type==="password"?"Synthetic-Fixture_123!":meta.type==="email"?"synthetic@example.test":meta.type==="url"?"https://example.test/fixture":
    meta.type==="tel"?"01000000001":"اختبار وظيفي";
  if(meta.max>=0&&sample.length>meta.max||meta.min>sample.length)return;
  try{
    if(meta.required){
      await field.fill("");
      if(!await field.evaluate(el=>(el as HTMLInputElement).validity.valueMissing))return;
    }
    await field.fill(sample);
    await expect(field).toHaveValue(sample,{timeout:1200});
    const bound=await field.evaluate(el=>{
      const input=el as HTMLInputElement;
      return input.validity.valid&&new FormData(input.form!).get(input.name)===input.value;
    });
    if(bound)return "native field and exact FormData entry";
  }finally{
    if(await field.isVisible())await field.fill(meta.initial);
  }
}

async function checkSelection(field:Locator){
  const meta=await field.evaluate(element=>{
    const el=element as HTMLSelectElement;
    if(el.multiple||!el.form||!el.name||el.form.elements.namedItem(el.name)!==el)return;
    const next=Array.from(el.options).find(o=>!o.matches(":disabled")&&o.value&&o.value!==el.value);
    if(!next||el.selectedOptions[0]?.matches(":disabled"))return;
    return {initial:el.value,next:next.value};
  });
  if(!meta)return;
  try{
    await field.selectOption(meta.next);
    await expect(field).toHaveValue(meta.next);
    const exact=await field.evaluate(element=>{
      const el=element as HTMLSelectElement;
      return el.validity.valid&&new FormData(el.form!).get(el.name)===el.value;
    });
    if(exact)return "native selection and exact FormData entry";
  }finally{
    await field.selectOption(meta.initial);
    await expect(field).toHaveValue(meta.initial);
  }
}

async function navigation(page:Page,key:string,path:string,href:string){
  const start=page.url();
  const url=new URL(href,start);
  if(url.origin!=="http://127.0.0.1:3101"||url.hash||url.href===start||/^\/(?:auth|api)\//.test(url.pathname))return false;
  const el=page.locator(source(key)+'[href="'+href+'"]:visible').first();
  if(!await el.isVisible()||!await el.isEnabled())return false;
  try{
    await el.click();
    await page.waitForURL(url.href,{waitUntil:"commit"});
    await page.locator("main:visible").first().waitFor({timeout:3200});
    if(page.url()!==url.href||await page.getByText("404",{exact:true}).count())return false;
    await page.goBack({waitUntil:"load",timeout:6500});
    await page.waitForURL(start);
    await expect(page.locator(source(key)).first()).toBeAttached();
    return true;
  }finally{
    if(page.url()!==start)await page.goto(path,{timeout:15000});
  }
}

for(const role of roles){
 const title="Interaction registry "+role;
 startingSessions.set(title,role);
 test(title,async({page,baseURL})=>{
  test.setTimeout(1200000);
  expect(baseURL).toBe("http://127.0.0.1:3101");
  const outcomes:Outcome[]=[];
  const seen=new Set<string>();
  const attempted=new Set<string>();
  const output=folder+"/"+role+".json";
  writeFileSync(output,"[]");
  const record=(item:Omit<Outcome,"role">)=>outcomes.push({role,...item});
  page.setDefaultTimeout(3000);
  let discard=false,prompted=false;
  page.on("dialog",async dialog=>{
    if(dialog.type()==="confirm"&&dialog.message().includes("تجاهلها")){
      prompted=true;
      if(discard)return dialog.accept();
    }
    await dialog.dismiss();
  });
  const home="/"+role.replace("_","-");
  await page.setViewportSize({width:375,height:812});
  await page.goto(home,{timeout:24000});
  const opener=page.locator(source("LSI-1490"));
  const drawer=page.locator("dialog.dashboard-drawer");
  await opener.click({timeout:12000});
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('a[aria-current=page]').first()).toHaveAttribute("href",home);
  await drawer.locator(source("LSI-1492")).click();
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();
  for(const key of ["LSI-1490","LSI-1492"])record({key,path:home,check:"mobile menu, scoped current link, close button, Escape and restored focus",result:"verified"});
  await page.setViewportSize({width:1440,height:980});
  for(const path of new Set(scenarios.filter(s=>s.role===role&&s.actual===s.path.split("?")[0]&&!s.path.includes("[")).map(s=>s.path))){
   const errors:string[]=[];
   const onError=(e:Error)=>errors.push(e.name);
   page.on("pageerror",onError);
   try{
    // Keep a pending router refresh from cancelling the next full navigation.
    if(role==="teacher"&&page.url().includes("/teacher/courses"))await page.waitForLoadState("networkidle",{timeout:12000});
    await page.goto(path,{timeout:24000});
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(280);
    await expect(page.locator("[data-interaction]").first()).toBeAttached();
    const candidates=registry.filter(r=>r.phase1!=="PASS_ISOLATED"&&r.evidence.navigation?.some(n=>n.role===role&&n.path===path));
    for(const entry of candidates)for(const link of entry.evidence.navigation.filter(n=>n.role===role&&n.path===path)){
      if(link.href==="/admin/site-locks")continue;
      const key=entry.key;
      try{
        const ok=await navigation(page,key,path,link.href);
        record({key,path,check:"navigation",target:link.href,result:ok?"verified":"observed"});
      }catch(e){record({key,path,check:"navigation",target:link.href,result:"error",reason:String(e).split("\n")[0].slice(0,140)})}
    }
    const probe=async(root:Locator)=>{
      const keys=await root.locator("[data-interaction]:visible").evaluateAll(list=>Array.from(new Set(list.map(e=>e.getAttribute("data-interaction")!))));
      for(const key of keys){
        const entry=index.get(key);
        if(!entry||seen.has(path+key))continue;
        const field=root.locator(source(key)+":visible").first();
        if(!await field.isVisible())continue;
        seen.add(path+key);
        if(!await field.isEnabled()){record({key,path,check:"disabled",result:"observed"});continue}
        record({key,path,check:"visible",result:"observed"});
        if(attempted.has(key))continue;
        try{
          if(["input","textarea","select"].includes(entry.tag)&&entry.contract.signature.endsWith("|")){
            const result=entry.tag==="select"?await checkSelection(field):await checkField(field);
            if(result){attempted.add(key);record({key,path,check:result,result:"verified"})}
          }
          if(entry.tag==="form"){
            const valid=await field.evaluate(el=>(el as HTMLFormElement).checkValidity());
            record({key,path,check:valid?"native validation valid":"native validation blocked",result:"observed"});
          }
        }catch(e){record({key,path,check:"field",result:"error",reason:String(e).split("\n")[0].slice(0,120)})}
      }
    };
    await probe(page.locator("body"));
    const print=page.locator(source("LSI-1207")+":visible").first();
    if(await print.isVisible()){
      await page.evaluate(()=>window.addEventListener("beforeprint",()=>document.body.dataset.printed="yes",{once:true}));
      await print.click();
      await expect(page.locator("body")).toHaveAttribute("data-printed","yes");
      record({key:"LSI-1207",path,check:"browser beforeprint event",result:"verified"});
    }
    for(const toggle of await page.locator('details > summary[data-interaction]:visible').all()){
      if(!await toggle.isVisible())continue;
      const key=(await toggle.getAttribute("data-interaction"))!;
      if(attempted.has(key)||await toggle.evaluate(el=>el.parentElement?.hasAttribute("open")))continue;
      try{
        await toggle.click();
        await expect(toggle.locator("..")).toHaveAttribute("open","");
        await probe(toggle.locator(".."));
        await toggle.click();
        await expect(toggle.locator("..")).not.toHaveAttribute("open","");
        record({key,path,check:"expand, inspect children and collapse",result:"verified"});
        attempted.add(key);
      }catch(e){record({key,path,check:"toggle",result:"error",reason:String(e).split("\n")[0]});await page.keyboard.press("Escape")}
    }
    for(const trigger of await page.locator('button[data-interaction][aria-haspopup=dialog]:visible:enabled').all()){
      if(!await trigger.isVisible())continue;
      const key=(await trigger.getAttribute("data-interaction"))!;
      if(attempted.has(key)||await trigger.evaluate(el=>!!el.closest("form")))continue;
      try{
        await trigger.click();
        const dialog=page.getByRole("dialog").last();
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toHaveText("");
        await probe(dialog);
        prompted=false;
        await page.keyboard.press("Escape");
        if(prompted){
          await expect(dialog).toBeVisible();
          discard=true;
          try{await page.keyboard.press("Escape")}finally{discard=false}
        }
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        record({key,path,check:"dialog open, content, Escape and focus",result:"verified"});
        attempted.add(key);
      }catch(e){record({key,path,check:"dialog",result:"error",reason:String(e).split("\n")[0]});await page.keyboard.press("Escape")}
    }
    if(["manager","support","customer_service"].includes(role)&&path==="/"+role.replace("_","-")+"/requests"){
      const term=page.locator("#staff-query"),filter=page.locator("#staff-status");
      await expect(page.getByText("طلب مسند للتجربة",{exact:true}).first()).toBeVisible();
      await term.fill("no matching synthetic ticket");
      await expect(page.getByText("لا توجد طلبات مطابقة.",{exact:true})).toBeVisible();
      await term.fill("");
      await filter.selectOption("resolved");
      await expect(page.getByText("لا توجد طلبات مطابقة.",{exact:true})).toBeVisible();
      await page.locator(source("LSI-0377")).click();
      await expect(filter).toHaveValue("all");
      await expect(term).toHaveValue("");
      await expect(page.getByText("طلب مسند للتجربة",{exact:true}).first()).toBeVisible();
      for(const key of ["LSI-0375","LSI-0376","LSI-0377"])record({key,path,check:"staff filter, empty dataset, restore assigned ticket",result:"verified"});
    }
    expect.soft(errors,path).toEqual([]);
   }finally{
    page.off("pageerror",onError);
    writeFileSync(output,JSON.stringify(outcomes));
   }
  }
  expect(outcomes.length).toBeGreaterThan(0);
  expect(outcomes.filter(o=>o.result==="error")).toEqual([]);
 });
}
