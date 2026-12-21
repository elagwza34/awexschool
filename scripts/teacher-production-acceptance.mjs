import {verifyParent} from "./parent-production-screens.mjs";
import {verifyStudent} from "./student-production-screens.mjs";
import { createHmac, randomUUID, randomBytes } from "node:crypto";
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
const visual=mode==="teacher-only"&&["before","after","additional"].includes(process.argv[4])?process.argv[4]:null;
check(/^[0-9a-f-]{36}$/.test(run) && ["parent-v2","teacher-contract","student-only","preflight","start","parent-only","teacher-only","connected","close"].includes(mode), "arguments");
const parentV2=mode==="parent-v2";
// The shared Auth directory and reporting jobs have no per-run tenant boundary.
// Preflight and cleanup remain available while connected parent tests use qa85_connected.
if(parentV2||mode==="parent-only"||mode==="connected"||mode==="start"){
  throw new Error("Parent Auth provisioning blocked on shared production. Run scripts/test-native-contracts.ps1 -ConnectedOnly.");
}
const connected=mode==="connected"||mode==="teacher-contract";
// Only the new synthetic user's own Auth enrollment is passed to this test helper.
function enrollmentCode(secret){
  const bits=[...secret.replace(/=+$/,"")].map(c=>{
    const n="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);
    check(n>=0,"invalid factor encoding");
    return n.toString(2).padStart(5,"0");
  }).join("");
  const bytes=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)));
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  try{
    const mac=createHmac("sha1",bytes).update(counter).digest();
    return String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,"0");
  }finally{bytes.fill(0);}
}
let linkedParent;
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
function linkSyntheticPair(create,scopeChange=false,guardian="parent") {
  check(["parent","parent-peer"].includes(guardian),"synthetic role");
  const ref = "ttldhvtrhsaiqxddcdwa";
  check(readFileSync("supabase/.temp/project-ref","utf8").trim()===ref,"project");
  for(const id of [ids[guardian],ids.student]) check(/^[0-9a-f-]{36}$/.test(id),"id");
  const pair = `guardian_id='${ids[guardian]}' and student_id='${ids.student}'`;
  const sql = `begin;
    set local lock_timeout='3s';
    do $$ begin
      if (select count(*) from auth.users u join public.account_roles r on r.user_id=u.id
        where raw_app_meta_data->>'qa_run'='${run}' and
        ((u.id='${ids[guardian]}' and role_code='parent' and email='${email(guardian)}')
        or (u.id='${ids.student}' and role_code='student' and email='${email("student")}')))<>2
      then raise exception 'wrong fixtures'; end if;
      ${scopeChange?`update public.guardian_links set guardian_access=${scopeChange==='restrict'?"array['finance']":"null"} where ${pair};`:create?`insert into public.guardian_links(guardian_id,student_id,guardian_access) values ('${ids[guardian]}','${ids.student}',${guardian==='parent-peer'?"array['finance']":'null'});`:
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
  check(roles.includes(role.replace(/-peer$/,"")) && owned(user,role), "ownership");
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
      const readProtectedPage = () => fetch(origin+"/"+role.replace(/-peer$/,""),{redirect:"manual",headers:{cookie:cookies[role]}});
      const page = await readProtectedPage().catch(()=>readProtectedPage());
      const blocked = [401,403].includes(page.status) ||
        ([302,303,307,308].includes(page.status)&&new URL(page.headers.get("location"),origin).pathname==="/login");
      console.log(role,"stale web",page.status,blocked);
      check(blocked,"stale access");
      if(role==="student"&&mode==="connected"){
        const expired=createClient(url,key,{global:{headers:{Authorization:"Bearer "+session.access_token}},auth:{persistSession:false,autoRefreshToken:false}});
        const totals=await expired.rpc("student_attendance_totals",{p_from:null,p_until:null,p_session:null});
        const report=await expired.rpc("family_learning_report",{p_student:id});
        observe("disabled identity cannot read student totals or report",[totals,report].every(r=>r.data===null&&(!r.error||[401,403].includes(r.status))));
      }
    }
  }
}
async function studentBoundary(view,actor,db,studentId){
  const response=await view.goto(origin+"/student/attendance",{waitUntil:"domcontentloaded"});
  if(actor==="teacher")await view.waitForURL(u=>u.origin===origin&&u.pathname==="/account",{timeout:15000}).catch(()=>{});
  const path=new URL(view.url()).pathname;
  console.log(actor,"student boundary",response?.status(),path);
  const totals=await db.rpc("student_attendance_totals",{p_from:null,p_until:null,p_session:null});
  if(actor==="student"){
    check(path==="/student/attendance"&&response?.ok(),"student route");
    check(!totals.error&&totals.data?.eligible===0,"new learner roster");
    await view.getByText("اكتمال التسجيل غير متاح · 0 من 0",{exact:true}).waitFor({timeout:15000});
    observe("new student totals",true);
    observe("no privileged links",await view.locator('a[href^="/admin"],a[href^="/owner"]').count()===0);
  }else{
    observe(actor+" no student route",new URL(view.url()).origin===origin&&path===(actor==="guest"?"/login":"/account")&&await view.getByText(/اكتمال التسجيل/).count()===0);
    observe(actor+" no student totals",totals.data===null&&(actor==="guest"?totals.error?.code==="42501":!totals.error));
    const profile=await db.from("profiles").select("user_id").eq("user_id",studentId);
    observe(actor+" no synthetic student profile",profile.error?.code==="42501"||(!profile.error&&profile.data?.length===0));
  }
}
const observations=[];
function observe(label,ok){
  console.log(label,ok?"pass":"failed");
  if(!ok){process.exitCode=1;observations.push(label);}
}
function syntheticQuery(query){
  const ref="ttldhvtrhsaiqxddcdwa";
  check(readFileSync("supabase/.temp/project-ref","utf8").trim()===ref && /^[0-9a-f-]{36}$/.test(ids.teacher),"project");
  const cli=process.platform==="win32"?process.env.APPDATA+"/npm/node_modules/supabase/node_modules/@supabase/cli-windows-x64/bin/supabase.exe":"supabase";
  const sql=`begin; set local lock_timeout='3s'; set local statement_timeout='8s';
    do $$ begin if not exists(select from auth.users where id='${ids.teacher}' and email='${email("teacher")}' and raw_app_meta_data->>'qa_run'='${run}') then raise exception 'ownership'; end if; end $$;
    ${query}
    commit;`;
  execFileSync(cli,["db","query","--linked","--project-ref",ref,"-o","json",sql],{stdio:"pipe",timeout:30000});
}
const fileKey=()=>ids.teacher+"/"+run+".png";
const storage=admin.storage.from("portal-private");
const materials=admin.storage.from("lesson-media");
let uploadedLesson=false;
async function clearFile(){
  syntheticQuery(`delete from liveschool_internal.portal_files where name='${fileKey()}' and owner_id='${ids.teacher}' and message_id is null and reviewed_at is null;
    do $$ begin if exists(select from liveschool_internal.portal_files where name='${fileKey()}') then raise exception 'file changed';end if;end $$;`);
  const removed=await storage.remove([fileKey()]);
  observe("private object removed",!removed.error && (await storage.exists(fileKey())).data===false);
}
async function liveChecks(role,db){
  const teacher=role==="teacher";
  const hours={p_day:3,p_start:600,p_end:630,p_remove:null};
  const read=async()=>db.rpc("teacher_hours",{p_teacher:ids.teacher});
  const mutation=mode==="teacher-contract"?null:await db.rpc("change_teacher_hours",hours);
  if(teacher){
    if(connected){
      const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
      const blocked=await fetch(origin+"/api/lesson-material",{method:"POST",headers:{origin,cookie:cookies.teacher,"content-type":"image/png"},body:image,redirect:"manual"});
      check(blocked.status===403,"unqualified author");
      const result=await materials.upload(fileKey(),image,{contentType:"image/png",upsert:false});
      check(!result.error,"private material fixture");
      uploadedLesson=true;
      console.log("unqualified author blocked; private fixture uploaded");
    }
    try {
      const ref="ttldhvtrhsaiqxddcdwa";
      check(readFileSync("supabase/.temp/project-ref","utf8").trim()===ref,"project");
      const sql=readFileSync("docs/teacher-dashboard-v2/08_SQL_HANDOFF/"+(connected?"85-connected-course":"84-drafts")+".sql","utf8")
        .replace(/^--[^\n]*\n/,"").replaceAll("__teacher__",ids.teacher).replaceAll("__run__",run);
      check(!/\bcommit\b/i.test(sql)&&sql.includes("rollback;"),"transaction");
      const cli=process.platform==="win32"?process.env.APPDATA+"/npm/node_modules/supabase/node_modules/@supabase/cli-windows-x64/bin/supabase.exe":"supabase";
      const contract="test-results/qa-drafts-"+run+".sql";
      writeFileSync(contract,sql,{flag:"wx"});
      const proof=JSON.parse(execFileSync(cli,["db","query","--linked","--project-ref",ref,"-o","json","--file",contract],{encoding:"utf8",stdio:"pipe",timeout:90000}));
      observe("rolled back course edit and remedial proposal",proof.rows[0]?.clean===true);
    }catch(error){
      const reason=String(error.stderr);
      console.log("draft contract",error.name,error.status,reason.match(/SQLSTATE [A-Z0-9]{5}/)?.[0],
        reason.match(/timeout|login role|duplicate key|read.only|denied|does not exist|violates|permission|statement|unexpected|context canceled|failed to connect|rate limit|invalid|connection refused/gi)?.slice(-6));
      observe("rolled back drafts",false);
    }
    if(mode==="teacher-contract")return;
    const slot=(await read()).data?.[0];
    observe("availability persisted",mutation.data===true&&slot?.start===600&&slot?.end===630);
    if(slot){
      observe("overlap rejected",(await db.rpc("change_teacher_hours",hours)).data===false);
      observe("availability withdrawn",(await db.rpc("change_teacher_hours",{...hours,p_remove:slot.id})).data===true && (await read()).data?.length===0);
    }
    const permission=await db.rpc("can_submit_file",{p_thread:null});
    console.log("teacher permission",permission.data===true,permission.error?.code??"ok");
    const form=new FormData();
    form.set("request",run);
    form.set("file",new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")],{type:"image/png"}),"qa.png");
    const denied=await fetch(origin+"/api/portal-file",{method:"POST",headers:{origin:"https://other.invalid",cookie:cookies.teacher},body:form,redirect:"manual"});
    check(denied.status===403,"origin");
    console.log("foreign origin blocked",denied.status);
    const tab=await browser.newContext({serviceWorkers:"block"});
    await tab.addCookies(cookies.teacher.split("; ").map(c=>({name:c.slice(0,c.indexOf("=")),value:c.slice(c.indexOf("=")+1),url:origin,secure:true})));
    const page=await tab.newPage();
    await page.goto(origin+"/account?portal=teacher",{waitUntil:"domcontentloaded"});
    check(new URL(page.url()).origin===origin,"browser target");
    const upload=await page.evaluate(async ({run,bytes})=>{
      const data=new FormData();
      data.set("request",run);
      data.set("file",new Blob([new Uint8Array(bytes)],{type:"image/png"}),"qa.png");
      const response=await fetch("/api/portal-file",{method:"POST",body:data,redirect:"error"});
      return {status:response.status,type:response.headers.get("content-type"),size:(await response.arrayBuffer()).byteLength};
    },{run,bytes:Array.from(new Uint8Array(await form.get("file").arrayBuffer()))});
    console.log("browser",upload);
    await tab.close();
    console.log("upload status",upload.status);
    observe("teacher upload",upload.status===204);
    if(upload.status!==204){
      const saved=await storage.upload(fileKey(),form.get("file"),{upsert:false,contentType:"image/png"});
      const submitted=await db.rpc("submit_portal_file",{p_thread:null,p_request:run,p_body:null,p_name:fileKey()});
      observe("storage and RPC outside web upload",!saved.error && submitted.data===true);
    }
  }else{
    if(connected){
      const otherLesson=await db.storage.from("lesson-media").download(fileKey());
      check(!otherLesson.data && otherLesson.error,"lesson isolation");
      console.log(role,"private lesson denied");
    }
    check(mutation.data===false&&(await read()).data?.length===0,"teacher mutation");
    const mark=await db.rpc("teacher_review_mark",{p_session:run,p_student:ids.student,p_status:"present",p_previous:null,p_reason:"QA"});
    const homework=await db.rpc("publish_group_homework",{p_group:run,p_title:"QA",p_instructions:"QA",p_due:"2030-01-01",p_late:false});
    const denied=r=>r.error?r.error.code==="42501":!r.data;
    check(denied(mark)&&denied(homework),"teacher actions");
    console.log(role,"teacher hours, mark and homework denied");
  }
  const download=await db.storage.from("portal-private").download(fileKey());
  const web=await fetch(origin+"/api/portal-file?key="+encodeURIComponent(fileKey()),{headers:{cookie:cookies[role]},redirect:"manual"});
  console.log(role,"file",web.status,!!download.data);
  if(!teacher)check(!download.data&&[401,403,404].includes(web.status),"foreign file");
  else observe("file read",!!download.data&&web.status===200);
  await db.realtime.setAuth(sessions[role].access_token);
  let received=false;
  const channel=db.channel("liveschool:inbox:"+ids.teacher,{config:{private:true}}).on("broadcast",{event:"refresh"},()=>{received=true;});
  try{
    const status=await new Promise(resolve=>channel.subscribe(resolve,10000));
    console.log(role,"private inbox",status);
    if(teacher&&status==="SUBSCRIBED"){
      syntheticQuery(`select realtime.send('{}'::jsonb,'refresh','liveschool:inbox:${ids.teacher}',true);`);
      for(let i=0;i<25&&!received;i++)await new Promise(r=>setTimeout(r,200));
      observe("realtime delivery",received);
    }else if(!teacher){
      check(status!=="SUBSCRIBED","foreign inbox");
      observe("foreign channel refused",status==="CHANNEL_ERROR");
    }else observe("realtime connection",false);
  }finally{await db.removeChannel(channel);db.realtime.disconnect();}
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
  if(parentV2||mode==="student-only"||connected||mode==="start"||mode==="teacher-only"||parentOnly){
    if(!parentOnly) writeFileSync(file,"{}",{flag:"wx"});
    for(const role of parentV2?["student","parent","parent-peer"]:mode==="connected"?[...roles,...roles.map(r=>r+"-peer")]:mode==="student-only"?["student"]:parentOnly?["parent"]:(mode==="teacher-only"||mode==="teacher-contract")?["teacher"]:roles){
      step = role+" create";
      const password = randomBytes(32).toString("hex")+"-A9a!";
      const created = await admin.auth.admin.createUser({email:email(role),password,email_confirm:true,user_metadata:{display_name:"QA "+role},app_metadata:{qa_run:run}});
      const user = created.data.user;
      if(created.error)console.log("Auth create failed",created.error.name,created.error.status,
        /^[a-z_]{1,60}$/.test(created.error.code??"")?created.error.code:"no-code");
      check(owned(user,role),"create");
      ids[role]=user.id;
      writeFileSync(file,JSON.stringify(ids));
      step = role+" assign";
      const assignedRole=role.replace(/-peer$/,"");
      const assigned = await admin.rpc("assign_created_account_role",{account_id:user.id,assigned_role:assignedRole});
      const result = await admin.from("account_roles").select("role_code").eq("user_id",user.id);
      check(assigned.data===true && result.data?.length===1 && result.data[0].role_code===assignedRole,"role");
      const jar = new Map();
      const ssr = createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:items=>items.forEach(({name,value})=>jar.set(name,value))}});
      step = role+" login";
      const login = await ssr.auth.signInWithPassword({email:email(role),password});
      check(login.data.user?.id===user.id,"login");
      sessions[role]=login.data.session;
      cookies[role]=[...jar].map(([k,v])=>k+"="+v).join("; ");
      if(assignedRole!==role){
        const report=await ssr.rpc("family_learning_report",{p_student:ids.student});
        check(!report.error&&report.data===null,"unexpected peer report");
        const periods=await ssr.rpc("learner_periods",{p_student:ids.student});
        observe(role+" unrelated family isolation",!periods.error&&Array.isArray(periods.data)&&!periods.data.length);
        const cross=await ssr.from("profiles").select("user_id").eq("user_id",ids.student);
        check(!cross.error&&!cross.data.length,"peer profile");
        if(parentV2&&role==="parent-peer"){
          step="second guardian";
          linkSyntheticPair(true,false,role);
          const active=await linkedParent.rpc("guardian_day_summary",{p_student:ids.student});
          const blocked=await ssr.rpc("guardian_day_summary",{p_student:ids.student});
          check(!active.error&&active.data?.today===0&&!blocked.error&&blocked.data===null,"independent scopes");
          for(const [guardian,other] of [[ssr,ids.parent],[linkedParent,user.id]]){
            const state=await guardian.rpc("family_requests");
            const denied=await guardian.from("profiles").select("user_id").eq("user_id",other);
            check(!denied.error&&!denied.data.length&&!state.error&&state.data?.links?.length===1&&
              !JSON.stringify(state.data).includes(other),"other guardian privacy");
          }
          linkSyntheticPair(false,false,role);
          console.log("two guardian scopes and peer privacy PASS");
        }
        continue;
      }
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
      if(parentV2 && role==="student") continue;
      if(role==="parent"){
        if(parentV2){
          step="unlinked intake";
          const pending=await ssr.rpc("submit_family_intake",{p_email:email("student"),p_relation:"QA synthetic",p_new:false});
          check(!pending.error && !!pending.data,"synthetic intake");
          try {
            const forbidden=await ssr.rpc("family_learning_report",{p_student:ids.student});
            check(!forbidden.error && forbidden.data===null,"premature report");
            const denied=await ssr.rpc("approve_family_intake",{p_request:pending.data,p_student:ids.student,p_verified:true,p_evidence:"QA synthetic"});
            check(!denied.error && denied.data===false,"self approval");
          } finally {
            const withdrawn=await ssr.rpc("request_family_link",{p_action:"cancel",p_id:pending.data});
            check(!withdrawn.error&&withdrawn.data===pending.data,"withdraw");
          }
          console.log("pending report blocked, self approval denied, synthetic withdrawal verified");
        }
        step="link";
        linkSyntheticPair(true);
        const linked=await ssr.from("guardian_links").select("student_id").eq("guardian_id",user.id);
        check(parentOnly?linked.data?.length===0:linked.data?.length===1 && linked.data[0].student_id===ids.student,"linked");
        console.log(parentOnly?"disabled learner hidden":"active learner visible");
        if(mode==="connected"||parentV2) linkedParent=ssr;
        if(parentV2){
          step="limited guardian";
          linkSyntheticPair(true,"restrict");
          const month=new Date().toISOString().slice(0,7)+"-01";
          const deniedReport=await ssr.rpc("family_month_archive",{p_student:ids.student,p_month:month,p_issue:true});
          const deniedConfig=await ssr.rpc("family_report_settings",{p_months:null});
          const emptyLedger=await ssr.rpc("family_balances",{p_student:ids.student,p_export:true});
          check(!deniedReport.error&&deniedReport.data===null&&!deniedConfig.error&&deniedConfig.data===null,"report permissions");
          check(!emptyLedger.error&&emptyLedger.data?.length===0,"export permission");
          console.log("restricted archive, admin settings and finance export PASS");
          const restricted=await ssr.rpc("guardian_day_summary",{p_student:ids.student});
          const hidden=await ssr.rpc("family_learning_report",{p_student:ids.student});
          const elevate=await ssr.rpc("review_guardian_access",{p_guardian:ids.parent,p_student:ids.student,p_permissions:["academic"],p_revision:"0",p_reason:"QA denied"});
          const directory=await ssr.rpc("family_access_directory");
          check(!restricted.error&&restricted.data===null&&!hidden.error&&hidden.data===null,"academic denial");
          check(!elevate.error&&elevate.data===false&&!directory.error&&directory.data?.length===0,"identity denial");
          console.log("restricted relationship academic denial and admin isolation PASS");
          linkSyntheticPair(true,"restore");
          const archive=await ssr.rpc("family_month_archive",{p_student:ids.student,p_month:month,p_issue:true});
          check(!archive.error&&archive.data?.length===0,"no invented academic record");
          console.log("empty archive with restored access PASS");
          step="parent production screens";
          const summary=await ssr.rpc("guardian_day_summary",{p_student:ids.student});
          observe("linked child summary",!summary.error && summary.data?.today===0 && summary.data?.rate===null);
          const path=ids.student+"/"+run+".png";
          const bucket=admin.storage.from("portal-private");
          const pixel=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
          const stored=await bucket.upload(path,pixel,{contentType:"image/png",upsert:false});
          if(stored.error)observe("private test upload",false);
          else try{
            check((await bucket.download(path)).data?.size===pixel.length,"test object");
            const fileRead=await ssr.storage.from("portal-private").download(path);
            check(!fileRead.data && fileRead.error,"private file exposure");
            console.log("parent denied private unshared child file");
          }finally{
            const removed=await bucket.remove([path]);
            check(!removed.error && (await bucket.exists(path)).data===false,"object removal");
            console.log("private object removed");
          }
          await ssr.realtime.setAuth(sessions.parent.access_token);
          try{
            for(const actor of ["parent","student"]){
              const channel=ssr.channel("liveschool:inbox:"+ids[actor],{config:{private:true}})
                .on("broadcast",{event:"refresh"},()=>{});
              const status=await new Promise(resolve=>channel.subscribe(resolve,10000));
              await ssr.removeChannel(channel);
              if(actor==="student")check(status!=="SUBSCRIBED","child inbox exposure");
              observe("parent realtime "+actor,status===(actor==="parent"?"SUBSCRIBED":"CHANNEL_ERROR"));
            }
          }finally{ssr.realtime.disconnect();}
          const tab=await browser.newContext({serviceWorkers:"block"});
          try{
            await tab.addCookies([...jar].map(([name,value])=>({name,value,url:origin,secure:true})));
            await verifyParent(await tab.newPage(),ids.student);
          }finally{await tab.close();}
          continue;
        }
      }
      if(!parentOnly&&!visual&&mode!=="student-only"){
        step=role+" operations";
        await liveChecks(role,ssr);
      }
      if(connected){
        const review=await ssr.rpc("exam_review_list");
        observe(role+" scoped queue",!review.error&&Array.isArray(review.data)&&!review.data.length);
        if(role==="parent"||role==="student"){
          const result=await ssr.rpc("family_learning_report",{p_student:ids.student});
          observe(role+" own family report",!result.error&&["work","notes","results"].every(key=>Array.isArray(result.data?.[key])&&!result.data[key].length));
          const skills=await ssr.rpc("remedial_skill_report",{p_view:"family",p_student:ids.student});
          observe(role+" family skills",!skills.error&&Array.isArray(skills.data)&&!skills.data.length);
        }
        const child=await browser.newContext({serviceWorkers:"block"});
        try {
          await child.addCookies([...jar].map(([name,value])=>({name,value,url:origin,secure:true})));
          const view=await child.newPage();
          if(mode==="teacher-contract")await studentBoundary(view,"teacher",ssr,run);
          if(mode==="connected"&&role==="student"){
            await studentBoundary(view,role,ssr,user.id);
            const stranger=await browser.newPage({serviceWorkers:"block"});
            try{await studentBoundary(stranger,"guest",client(),user.id);}finally{await stranger.close();}
            const instructor=await browser.newPage({serviceWorkers:"block"});
            try{
              await instructor.context().addCookies(cookies.teacher.split("; ").map(c=>({name:c.slice(0,c.indexOf("=")),value:c.slice(c.indexOf("=")+1),url:origin,secure:true})));
              const tutor=createClient(url,key,{global:{headers:{Authorization:"Bearer "+sessions.teacher.access_token}},auth:{persistSession:false,autoRefreshToken:false}});
              await studentBoundary(instructor,"teacher",tutor,user.id);
            }finally{await instructor.close();}
          }
          await view.goto(origin+"/admin/assignments",{waitUntil:"domcontentloaded"});
          observe(role+" blocked from admin review",new URL(view.url()).pathname!=="/admin/assignments");
        } finally { await child.close(); }
        continue;
      }
      const context = await browser.newContext({serviceWorkers:"block"});
      await context.addCookies([...jar].map(([name,value])=>({name,value,url:origin,secure:true})));
      const page = await context.newPage();
      if(mode==="student-only"){
        step="student checks";
        const plans=await ssr.rpc("student_installments",{p_admin:false});
        check(!plans.error&&Array.isArray(plans.data)&&!plans.data.length,"unexpected installment data");
        const staff=await ssr.rpc("student_installments",{p_admin:true});
        check(!staff.error&&Array.isArray(staff.data)&&!staff.data.length,"unexpected staff data");
        const publish=await ssr.rpc("publish_subject_plan",{p_booking:run,p_schedule:[],p_grace:0});
        observe("student plan publication denied",publish.error?.code==="42501");
        const missing=await ssr.rpc("pay_subject_installment",{p_order:run,p_method:run,p_reference:"QA-NO-ORDER",p_request:run});
        observe("unowned installment denied",["P0002","42501"].includes(missing.error?.code));
        const bookmark=await ssr.rpc("lesson_bookmark",{p_course:run,p_lesson:run,p_asset:run+".mp4",p_ms:1000,p_revision:0});
        observe("unentitled playback write denied",bookmark.error?.code==="42501");
        for(const [operation,args] of [
          ["publish_staged_plan",{p_booking:run,p_schedule:[],p_grace:0}],
          ["manage_help_article",{p_id:run,p_title:"QA",p_body:"QA",p_category:"technical",p_publish:false}],
          ["pin_class_message",{p_thread:run,p_message:null}],
          ["thread_options",{p_thread:run,p_muted:true,p_archived:false}],
        ]){
          const denied=await ssr.rpc(operation,args);
          observe(operation+" denied",denied.error?.code==="42501");
        }
        const stage=await ssr.rpc("pay_stage",{p_order:run,p_seq:1,p_method:run,p_reference:"QA-NO-ORDER",p_request:run});
        observe("unowned stage denied",["P0002","42501"].includes(stage.error?.code));
        const withdrawal=await ssr.rpc("withdraw_student_ticket",{p_ticket:run});
        observe("unowned withdrawal denied",!withdrawal.error&&withdrawal.data===false);
        const prefs=await ssr.rpc("my_thread_controls");
        observe("private controls available",!prefs.error&&prefs.data!=null);
        for(const [name,args] of [
          ["request_group_change",{p_item:run,p_target:run,p_token:run,p_reason:"QA"}],
          ["object_to_mark",{p_session:run,p_desired:"late",p_body:"QA",p_token:run}],
          ["recommendation_choice",{p_id:run,p_action:"saved"}],
          ["progress_learner",{p_current:run,p_year:new Date().getFullYear(),p_grade:"QA"}],
          ["permit_revision",{p_task:run,p_student:run,p_at:new Date().toISOString()}],
          ["replace_homework",{p_task:run,p_permission:run,p_answer:"QA"}],
          ["decide_operation",{p_id:run,p_accept:true,p_reply:"QA"}],
        ]){
          const result=await ssr.rpc(name,args);
          observe(name+" denied",!result.error&&result.data===false);
        }
        for(const [name,args] of [["student_group_choices",{}],["learner_periods",{p_student:run}],["operation_history",{p_view:"self"}]]){
          const result=await ssr.rpc(name,args);
          observe(name+" isolated",!result.error&&Array.isArray(result.data)&&result.data.length===0);
        }
        const history=await ssr.rpc("homework_revisions",{p_task:run,p_student:run});
        observe("private submission history",!history.error&&history.data===null);
        for (const [name,args] of [
          ["ask_exam_review",{p_attempt:run,p_ordinal:1,p_body:"QA missing attempt",p_token:run}],
          ["finalize_exam_review",{p_request:run,p_accept:true,p_points:1,p_reason:"QA missing request"}],
          ["review_student_closure",{p_id:run,p_accept:true,p_identity:"QA NONE",p_retention:"QA NONE",p_reply:"QA NONE"}],
          ["finish_student_closure",{p_id:run}],
          ["progress_cohort",{p_ids:[run],p_grade:"QA",p_year:2027}],
          ["confirm_learner_contacts",{p_request:run}],
        ]) {
          const result=await ssr.rpc(name,args);
          observe(name+" denied",!result.error&&result.data===false);
        }
        for (const name of ["exam_review_list","learner_private_versions","closure_summary","recommended_bookings","remedial_skill_report"]) {
          const result=await ssr.rpc(name,name==="remedial_skill_report"?{p_view:"family",p_student:run}:{});
          observe(name+" isolated",!result.error&&Array.isArray(result.data)&&result.data.length===0);
        }
        const conflict=await ssr.rpc("student_schedule_conflict",{p_first:run,p_second:crypto.randomUUID()});
        observe("unowned conflict denied",!conflict.error&&conflict.data===null);
        const reportResult=await ssr.rpc("report_chat_message",{p_message:run,p_reason:"Missing synthetic record"});
        observe("no complaint without visible evidence",!reportResult.error&&reportResult.data===false);
        const review=await ssr.rpc("review_chat_report",{p_case:run,p_reason:"Not authorized",p_close:false});
        observe("complaint review denied",!review.error&&review.data===null);
        const queue=await ssr.rpc("reported_message_queue");
        observe("private complaint queue empty",!queue.error&&Array.isArray(queue.data)&&!queue.data.length);
        const policy=await ssr.rpc("student_indicator_policy",{p_student:run});
        observe("unrelated indicator blocked",!policy.error&&policy.data===null);
        const report=await ssr.rpc("family_learning_report",{p_student:run});
        observe("unlinked report denied",!report.error&&report.data===null);
        if(process.argv[4]!=="history-only")await verifyStudent(page,run,observe);
        if(process.argv[4]==="private-flows"){
          check(owned(user,role)&&role==="student","MFA fixture ownership");
          step="private invitation";
          await page.goto(origin+"/account?portal=student");
          const panel=page.locator("details").filter({has:page.getByText("روابط الأسرة",{exact:true})});
          const requests=async()=>{
            const current=await ssr.rpc("family_requests");
            check(!current.error&&current.data?.links?.length===0&&Array.isArray(current.data.requests),"private request state");
            return current.data.requests;
          };
          check(!(await requests()).length,"fresh private requests");
          try{
            await panel.locator("summary").click({timeout:8000});
            await panel.getByRole("button",{name:"إنشاء رمز ربط"}).click();
            await panel.locator("code").waitFor({state:"attached"});
            await page.reload();
            await panel.locator("code").waitFor({state:"attached"});
            const list=await requests();
            check(list.length===1&&!list[0].paired&&list[0].id===await panel.locator("code").textContent(),"persisted private invitation");
            observe("private invitation after reload",true);
            const review=await ssr.rpc("review_family_link",{p_id:list[0].id,p_approve:true,p_verified:true,p_evidence:"QA"});
            check(!review.error&&review.data===false,"family review denied");
            observe("student cannot approve own request",true);
            await panel.locator("summary").click();
            await panel.getByRole("button",{name:"سحب الطلب"}).click();
            await panel.locator("code").waitFor({state:"detached"});
            check(!!(await requests())[0].closed,"withdrawal durable");
            observe("invitation withdrawn without access",true);
          }finally{
            for(const request of await requests()){
              if(!request.paired&&!request.closed)await ssr.rpc("request_family_link",{p_action:"cancel",p_id:request.id});
            }
            check((await requests()).every(r=>r.closed&&!r.paired),"no outstanding invitation");
          }
          step="MFA verification";
          await page.getByRole("link",{name:"إدارة تطبيق المصادقة"}).click();
          const enroll=page.getByRole("button",{name:"ربط تطبيق المصادقة"});
          await enroll.waitFor({timeout:15000});
          const factors=await ssr.auth.mfa.listFactors();
          check(!factors.error&&!factors.data.all.length,"fresh synthetic MFA state");
          const started=await ssr.auth.mfa.enroll({factorType:"totp",friendlyName:"QA-"+run});
          if(started.error)observe("synthetic enrollment available",false);
          else{
            try{
              const factorList=await ssr.auth.mfa.listFactors();
              observe("unconfirmed factor never grants assurance",!factorList.error&&!factorList.data.totp.length&&
                factorList.data.all.some(f=>f.id===started.data.id&&f.status==="unverified")&&
                (await ssr.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel==="aal1");
              const verified=await ssr.auth.mfa.challengeAndVerify({factorId:started.data.id,code:enrollmentCode(started.data.totp.secret)});
              check(!verified.error&&verified.data.user.id===user.id,"synthetic TOTP confirmation");
              sessions[role]=(await ssr.auth.getSession()).data.session;
              check((await ssr.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel==="aal2","factor assurance");
              observe("verified student AAL2",true);
              const policyWrite=await ssr.rpc("set_student_mfa",{p_required:false});
              check(!policyWrite.error&&policyWrite.data===false,"not a policy administrator");
              observe("student policy mutation denied at AAL2",true);
              const authorized=await ssr.rpc("student_mfa_policy");
              observe("policy readable with second factor",!authorized.error&&typeof authorized.data==="boolean");
              const restricted=await page.goto(origin+"/student/attendance");
              await page.waitForURL(origin+"/account/mfa",{timeout:12000}).catch(()=>{});
              observe("old browser session challenged",page.url()===origin+"/account/mfa"||restricted?.status()===403);
            }finally{
              await ssr.auth.mfa.unenroll({factorId:started.data.id});
              const after=await ssr.auth.mfa.listFactors();
              check(!after.error&&after.data.all.length===0,"synthetic factor removed");
              observe("synthetic factor removed",true);
              const renewed=await ssr.auth.refreshSession();
              check(renewed.data.user?.id===user.id,"session renewal");
              sessions[role]=renewed.data.session;
              cookies[role]=[...jar].map(([k,v])=>k+"="+v).join("; ");
              await context.clearCookies();
              await context.addCookies([...jar].map(([name,value])=>({name,value,url:origin,secure:true})));
            }
          }
        }
        const exams=await page.goto(origin+"/exams");
        const historyHeading=page.getByRole("heading",{name:"سجل المحاولات",exact:true});
        const rendered=await historyHeading.waitFor({state:"visible",timeout:15000}).then(()=>true).catch(()=>false);
        console.log("exam status",exams?.status(),new URL(page.url()).pathname,"alerts",await page.locator("main [role=alert]").count());
        observe("attempt history",rendered&&await page.getByText("لا توجد محاولات بعد.",{exact:true}).isVisible());
        await context.close();
        continue;
      }
      if(visual) {
        page.on("pageerror",err=>console.log("client error",err.name));
        page.on("response",res=>{if(res.request().resourceType()==="script"&&res.status()>=400)console.log("script",res.status());});
      }
      await page.route("**/*",route=>{
        const req=route.request();
        const target=new URL(req.url());
        const isInboxRead=visual && target.origin===url && req.method()==="POST" &&
          ["/rest/v1/rpc/messaging_thread_list","/rest/v1/rpc/messaging_contact_list","/rest/v1/rpc/messaging_tickets"].includes(target.pathname);
        if(isInboxRead)return route.continue();
        return [origin,url].includes(new URL(req.url()).origin) && ["GET","HEAD"].includes(req.method())?route.continue():route.abort();
      });
      for(const path of role==="teacher"?paths:role==="student"?["/student",...paths]:["/parent","/teacher"]){
        step=role+" "+path;
        const res=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:45000});
        if(visual==="after"){
          await page.waitForLoadState("load");
          await page.waitForFunction(()=>Object.keys(document.querySelector(".ts-bar button")??{}).some(k=>k.startsWith("__reactProps")),null,{timeout:15000});
        }
        const denied=role!=="teacher"&&path.startsWith("/teacher");
        if(denied && res.status()===200)
          await page.waitForURL(u=>u.origin===origin&&u.pathname==="/account",{timeout:12000}).catch(()=>{});
        const dest=new URL(page.url()).pathname;
        if(path==="/account?portal=teacher"){
          const agreements=await page.getByText("مراجعة اتفاقيات أجر الحصص",{exact:true}).count();
          check(role==="teacher"?agreements===1:agreements===0,"account isolation");
          console.log(role,"account scope verified");
        }
        const heading=await page.locator("h1").count();
        const errors=await page.getByText(/تعذر تحميل|حدث خطأ|Application error|Internal Server Error/).count();
        let fit=true;
        if(visual)check(res.status()===200&&dest===path.split("?")[0]&&heading>0,"capture scope");
        for(const width of visual==="additional"?[768,1024,1920]:visual?[375,768,1024,1440,1920]:[375,1440]){
          await page.setViewportSize({width,height:900});
          if(visual){
            await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
            const index=String(paths.indexOf(path)+1).padStart(2,"0");
            if(visual==="after"){

              const menu=page.getByRole("navigation",{name:"أقسام لوحة المدرس"});
              const toggle=page.getByRole("button",{name:"فتح القائمة"});
              if(width<1024){
                await toggle.click({timeout:6000});
                await page.locator("dialog.ts-rail[open]").waitFor({timeout:3000});
                check(await page.evaluate(()=>document.activeElement.closest("dialog")!==null),"dialog focus");
              }
              check(await menu.getByRole("link").count()===12,"teacher links");
              check(await menu.locator('[aria-current="page"]').count()===1,"current page");
              check(await page.locator('summary[aria-label^="الإشعارات"]:visible').count()===1,"canonical bell");
              if(width<1024){
                if(index==="01")await page.screenshot({path:`docs/production-closure/screenshots/teacher/${run}/drawer-${width}.png`,animations:"disabled",mask:[page.getByText(/@example\.com/i)]});
                await page.keyboard.press("Escape");
                check(await toggle.evaluate(el=>document.activeElement===el),"restore focus");
              }
              if(width===375){
                const bell=page.locator('summary[aria-label^="الإشعارات"]:visible');
                await bell.click();
                check(await bell.evaluate(el=>el.parentElement.open),"notifications");
                await bell.click();
                if(index==="12"){
                  for(const summary of await page.locator(".ts-settings>details>summary").all()){
                    await summary.click();
                    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"account fit");
                    await summary.click();
                  }
                }
                if(index==="10"||index==="11"){
                  const field=page.locator('main input[type=search]').first();
                  await field.fill("QA",{timeout:4000});
                  await field.fill("");
                  await field.blur();
                  await page.getByText("جاري تحميل المحادثات...",{exact:true}).waitFor({state:"hidden",timeout:10000});
                }
                await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
              }
            }
            if(visual==="after" && [375,1440].includes(width)){
              const {default:AxeBuilder}=await import("@axe-core/playwright");
              const scan=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
              console.log("axe",index,width,JSON.stringify(scan.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target])));
            }
            const metrics=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.dir,Array.from(document.querySelectorAll('[aria-current=page]')).filter(e=>e.getClientRects().length).length]);
            console.log(index,width,...metrics);
            if(visual==="additional"||[375,1440].includes(width)){
              await page.screenshot({path:`docs/production-closure/screenshots/teacher/${run}/${index}-${width}.png`,fullPage:true,animations:"disabled",mask:[page.getByText(/@example\.com/i),page.locator('input,textarea')],maskColor:"#b4c3ba"});
            }
          }
          fit &&= await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
        }
        const pass=denied?(dest==="/account"||[401,403].includes(res.status())):
          res.status()===200&&dest===path.split("?")[0]&&heading>0&&!errors&&fit;
        console.log(step,res.status(),dest,{heading,errors,fit,pass});
        if(!pass)process.exitCode=1;
        if(visual)console.log("alerts",await page.locator("main [role=alert]:visible").count());
        if(denied)check(pass,"route scope");
      }
      await context.close();
    }
  }
    if(linkedParent){
      step="parent revocation";
      const before=await linkedParent.rpc("family_learning_report",{p_student:ids.student});
      check(!before.error&&Array.isArray(before.data?.work),"linked access prerequisite");
      linkSyntheticPair(false);
      if(parentV2){
        const summary=await linkedParent.rpc("guardian_day_summary",{p_student:ids.student});
        check(!summary.error && summary.data===null,"stale summary");
        console.log("existing parent session lost summary access");
      }
      const after=await linkedParent.rpc("family_learning_report",{p_student:ids.student});
      check(!after.error&&after.data===null,"stale family report");
      observe("existing parent session lost report access",true);
      const child=await linkedParent.from("profiles").select("user_id").eq("user_id",ids.student);
      check(!child.error&&child.data.length===0,"stale profile access");
      observe("existing parent session lost profile access",true);
      const identity=await linkedParent.auth.getUser();
      check(!identity.error&&identity.data.user.id===ids.parent,"parent still authenticated");
    }
} catch (error) {
  console.log("stopped",step,error.name,error.stack?.match(/teacher-production-acceptance\.mjs:\d+:\d+/g));

  process.exitCode=1;
} finally {
  if(uploadedLesson)try{
    const removed=await materials.remove([fileKey()]);
    observe("private lesson removed",!removed.error&&(await materials.exists(fileKey())).data===false);
  }catch{console.log("verify lesson cleanup");process.exitCode=1;}
  if(mode!=="teacher-contract"&&!visual&&!parentOnly&&ids.teacher)try{await clearFile();}catch{console.log("check file cleanup");process.exitCode=1;}
  if(parentV2&&ids["parent-peer"]&&ids.student)try{linkSyntheticPair(false,false,"parent-peer");}catch{console.log("verify peer unlink");process.exitCode=1;}
  if(ids.parent && ids.student)try{linkSyntheticPair(false);}catch{console.log("verify unlink");process.exitCode=1;}
  for(const [role,id] of Object.entries(ids)){
    if(parentOnly&&role!=="parent")continue;
    try {await cleanup(role,id);} catch {console.log(role,"cleanup requires verification");process.exitCode=1;}
  }
  await browser?.close();
}
