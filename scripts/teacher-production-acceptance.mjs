import { randomUUID, randomBytes } from "node:crypto";
import { writeFileSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";

const origin = "https://liveschool.awexen.com";
const url = "https://ttldhvtrhsaiqxddcdwa.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const check = (ok, label) => { if (!ok) throw new Error(label); };
check(url === process.env.NEXT_PUBLIC_SUPABASE_URL && key && secret, "target");
const admin = createClient(url, secret, {auth:{persistSession:false, autoRefreshToken:false}});
const paths = ["","/courses","/groups","/remedial-classes","/sessions","/attendance","/assignments","/progress","/finance","/inbox","/help"].map(s=>"/teacher"+s).concat("/account?portal=teacher");
const roles = ["teacher","student","parent"];
const [mode, run] = process.argv.slice(2);
check(/^[0-9a-f-]{36}$/.test(run) && ["preflight","start","parent-only","close"].includes(mode), "arguments");
const file = "test-results/qa-"+run+".json";
const parentOnly = mode==="parent-only";
const ids = mode==="close"||parentOnly?JSON.parse(readFileSync(file,"utf8")):{};
if(parentOnly){
  check(ids.teacher && ids.student && !ids.parent,"prior run");
  for(const role of ["teacher","student"]){
    const {data:{user}}=await admin.auth.admin.getUserById(ids[role]);
    check(owned(user,role) && Date.parse(user.banned_until)>Date.now(),"closed fixtures");
  }
}
const sessions = {};
const cookies = {};
function linkSyntheticPair(create) {
  const ref = "ttldhvtrhsaiqxddcdwa";
  check(readFileSync("supabase/.temp/project-ref","utf8").trim()===ref,"project");
  for(const id of [ids.parent,ids.student]) check(/^[0-9a-f-]{36}$/.test(id),"id");
  const pair = `guardian_id='${ids.parent}' and student_id='${ids.student}'`;
  const sql = `begin;
    set local lock_timeout='3s';
    do $$ begin
      if (select count(*) from auth.users u join public.account_roles r on r.user_id=u.id
        where raw_app_meta_data->>'qa_run'='${run}' and
        ((u.id='${ids.parent}' and role_code='parent' and email='${email("parent")}')
        or (u.id='${ids.student}' and role_code='student' and email='${email("student")}')))<>2
      then raise exception 'wrong fixtures'; end if;
      ${create?`insert into public.guardian_links(guardian_id,student_id) values ('${ids.parent}','${ids.student}');`:
        `delete from public.guardian_links where ${pair};`}
    end $$;
    commit;
    select exists(select from public.guardian_links where ${pair}) linked;`;
  const cli=process.platform==="win32"?process.env.APPDATA+"/npm/node_modules/supabase/node_modules/@supabase/cli-windows-x64/bin/supabase.exe":"supabase";
  const result = JSON.parse(execFileSync(cli,["db","query","--linked","--project-ref",ref,"-o","json",sql],{encoding:"utf8",stdio:"pipe",timeout:60000}));
  check(result.rows[0].linked===create,"link");
  console.log("synthetic link",create);
}
function email(role){ return "lsqa-"+run+"-"+role+"@example.com"; }
function owned(user,role){ return user?.email===email(role) && user.app_metadata?.qa_run===run; }
const client = () => createClient(url,key,{auth:{persistSession:false, autoRefreshToken:false}});
async function cleanup(role,id) {
  const {data:{user}} = await admin.auth.admin.getUserById(id);
  check(roles.includes(role) && owned(user,role), "ownership");
  const session = sessions[role];
  const logout = session ? await admin.auth.admin.signOut(session.access_token,"global") : null;
  const ban = await admin.auth.admin.updateUserById(id,{ban_duration:"876000h"});
  const disabled = await admin.from("profiles").update({status:"disabled"}).eq("user_id",id).select("status").single();
  console.log(role,"ban",!ban.error,"disabled",disabled.data?.status==="disabled","signedOut",logout?.error===null);
  check(!ban.error && disabled.data?.status==="disabled","disable");
  if(session){
    const stale = await fetch(url+"/rest/v1/rpc/teacher_workspace",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:"{}"});
    const refresh = await client().auth.refreshSession({refresh_token:session.refresh_token});
    console.log(role,"old JWT",stale.status,"refresh rejected",!!refresh.error);
    check([401,403].includes(stale.status)&&refresh.error&&!logout.error,"revoke");
    if(cookies[role]){
      const page = await fetch(origin+"/"+role,{redirect:"manual",headers:{cookie:cookies[role]}});
      const blocked = [401,403].includes(page.status) ||
        ([302,303,307,308].includes(page.status)&&new URL(page.headers.get("location"),origin).pathname==="/login");
      console.log(role,"stale web",page.status,blocked);
      check(blocked,"stale access");
    }
  }
}
let browser;
let step = "preflight";
try {
  if(mode!=="close"){
    const probe = await admin.from("profiles").select("user_id").eq("user_id",randomUUID());
    check(!probe.error && !probe.data.length,"probe");
    browser = await chromium.launch({headless:true});
    console.log("preflight OK");
  }
  if(mode==="start"||parentOnly){
    if(!parentOnly) writeFileSync(file,"{}",{flag:"wx"});
    for(const role of parentOnly?["parent"]:roles){
      step = role+" create";
      const password = randomBytes(32).toString("hex")+"-A9a!";
      const created = await admin.auth.admin.createUser({email:email(role),password,email_confirm:true,user_metadata:{display_name:"QA "+role},app_metadata:{qa_run:run}});
      const user = created.data.user;
      check(owned(user,role),"create");
      ids[role]=user.id;
      writeFileSync(file,JSON.stringify(ids));
      step = role+" assign";
      const assigned = await admin.rpc("assign_created_account_role",{account_id:user.id,assigned_role:role});
      const result = await admin.from("account_roles").select("role_code").eq("user_id",user.id);
      check(assigned.data===true && result.data?.length===1 && result.data[0].role_code===role,"role");
      const jar = new Map();
      const ssr = createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:items=>items.forEach(({name,value})=>jar.set(name,value))}});
      step = role+" login";
      const login = await ssr.auth.signInWithPassword({email:email(role),password});
      check(login.data.user?.id===user.id,"login");
      sessions[role]=login.data.session;
      cookies[role]=[...jar].map(([k,v])=>k+"="+v).join("; ");
      step = role+" scope";
      const workspace = await ssr.rpc("teacher_workspace");
      console.log(role,"workspace",workspace.error?.code??"ok",!!workspace.data?.summary);
      check(role==="teacher"?!!workspace.data?.summary:!workspace.data?.summary,"scope");
      if(role==="teacher")for(const field of ["courses","groups","classes","sessions","tasks","exams"])
        check(!workspace.data[field]?.length,"unexpected data");
      for(const other of Object.values(ids).filter(id=>id!==user.id)){
        const cross = await ssr.from("profiles").select("user_id").eq("user_id",other);
        check(!cross.error && !cross.data.length,"isolation");
      }
      if(role==="parent"){
        step="link";
        linkSyntheticPair(true);
        const linked=await ssr.from("guardian_links").select("student_id").eq("guardian_id",user.id);
        check(parentOnly?linked.data?.length===0:linked.data?.length===1 && linked.data[0].student_id===ids.student,"linked");
        console.log(parentOnly?"disabled learner hidden":"active learner visible");
      }
      const context = await browser.newContext({serviceWorkers:"block"});
      await context.addCookies([...jar].map(([name,value])=>({name,value,url:origin,secure:true})));
      const page = await context.newPage();
      await page.route("**/*",route=>{
        const req=route.request();
        return [origin,url].includes(new URL(req.url()).origin) && ["GET","HEAD"].includes(req.method())?route.continue():route.abort();
      });
      for(const path of role==="teacher"?paths:["/"+role,"/teacher"]){
        step=role+" "+path;
        const res=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:45000});
        const denied=role!=="teacher"&&path==="/teacher";
        if(denied && res.status()===200)
          await page.waitForURL(u=>u.origin===origin&&u.pathname==="/account",{timeout:12000}).catch(()=>{});
        const dest=new URL(page.url()).pathname;
        const heading=await page.locator("h1").count();
        const errors=await page.getByText(/تعذر تحميل|حدث خطأ|Application error|Internal Server Error/).count();
        let fit=true;
        for(const width of [375,1440]){
          await page.setViewportSize({width,height:900});
          fit &&= await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
        }
        const pass=denied?(dest==="/account"||[401,403].includes(res.status())):
          res.status()===200&&dest===path.split("?")[0]&&heading>0&&!errors&&fit;
        console.log(step,res.status(),dest,{heading,errors,fit,pass});
        if(!pass)process.exitCode=1;
        if(denied)check(pass,"route scope");
      }
      await context.close();
    }
  }
} catch {
  console.log("stopped",step);
  process.exitCode=1;
} finally {
  if(ids.parent && ids.student)try{linkSyntheticPair(false);}catch{console.log("verify unlink");process.exitCode=1;}
  for(const [role,id] of Object.entries(ids)){
    if(parentOnly&&role!=="parent")continue;
    try {await cleanup(role,id);} catch {console.log(role,"cleanup requires verification");process.exitCode=1;}
  }
  await browser?.close();
}
