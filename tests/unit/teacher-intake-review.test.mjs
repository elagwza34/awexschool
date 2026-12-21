import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(name,ctx,next){
  const modules={
    "@/lib/supabase/server":"export const sessionClient=()=>({rpc:globalThis.intakeRpc}),ownerClient=()=>globalThis.intakeMock,getAccount=()=>globalThis.intakeUser;",
    "next/cache":"export function revalidatePath(){}",
    "./teacher-session":"export const readTeacherSessionAccount=()=>globalThis.intakeUser;",
    "server-only":""
  };
  if(Object.hasOwn(modules,name))return {shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(modules[name])};
  if(name==="./intake-files")return next(name+".ts",ctx);
  if(name==="@/features/catalog/material-format")return next("../../src/features/catalog/material-format.ts",{...ctx,parentURL:import.meta.url});
  return next(name,ctx);
}});
const {recordIntake,readIntakeEvidence}=await import("../../src/features/teachers/intake-review.ts");
const id="11111111-1111-4111-8111-111111111111";
test("identity is gated by acceptance, linked account and agreement version; admin downloads require audit",async()=>{
  const rows=[{actor:"teacher",kind:"application"}],audit=[];
  let status="pending",auditFails=false,writeFails=false;
  globalThis.intakeMock={from(table){
    const filters={};
    const data=()=>rows.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));
    return {select(){return this;},eq(k,v){if(k!=="reference")filters[k]=v;return this;},
      get data(){return data();},
      maybeSingle(){return {data:table==="teacher_applications"?{status}:data()[0]};},
      insert(row){
        if(writeFails)return {error:true};
        if(table==="teacher_intake_access"){if(auditFails)return {error:true};audit.push(row);}
        else rows.push({...row,created_at:"version"});
        return {error:null};
      }};
  }};
  const login=(who)=>{globalThis.intakeUser={roles:who==="admin"?["admin"]:[],user:{id:who}};};
  const form=new FormData();
  for(const [key,v] of Object.entries({reference:id,kind:"review",agreement:"approved text",interview:"reviewed",version:"version",agree:"yes",official:"one two three four",national:"12345678901234",start:"2026-12-19",checked:"yes"}))form.set(key,v);
  const pdf=new File(["%PDF-1.7\n%fixture\n%%EOF"],"fixture.pdf",{type:"application/pdf"});
  form.set("card",pdf);form.set("degree",pdf);
  login("admin");
  await recordIntake("",form);assert.equal(rows.length,1);
  status="accepted";await recordIntake("",form);assert.equal(rows.length,2);
  form.set("kind","verified");await recordIntake("",form);assert.equal(rows.length,2);
  form.set("kind","identity");login("other");await recordIntake("",form);assert.equal(rows.length,2);
  login("teacher");form.set("version","stale");await recordIntake("",form);assert.equal(rows.length,2);
  form.set("version","version");
  form.delete("national");
  form.set("official","user@example.test");await recordIntake("",form);assert.equal(rows.length,2);
  form.set("official","one two three four");
  writeFails=true;
  assert.match(await recordIntake("",form),/تعذّر تأكيد حفظ المستندات/);
  assert.equal(rows.length,2);
  writeFails=false;
  assert.equal(await recordIntake("",form),"تم الحفظ.");
  assert.equal(await recordIntake("",form),"تم الحفظ.");
  assert.equal(rows.length,3);
  assert.equal(rows.at(-1).details.name,"one two three four");
  assert.deepEqual(Object.keys(rows.at(-1).files).sort(),["card","degree"]);
  assert.equal(await readIntakeEvidence("identity",id,"card"),null);
  login("admin");auditFails=true;assert.equal(await readIntakeEvidence("identity",id,"card"),null);
  auditFails=false;assert.equal((await readIntakeEvidence("identity",id,"card")).ext,"pdf");assert.equal(audit.length,1);
  form.set("kind","verified");form.set("grade","primary-1");
  let calls=0;
  globalThis.intakeRpc=(name,args)=>{
    calls++;
    assert.equal(name,"approve_teacher_documents");
    assert.deepEqual(args,{p_application:id,p_start:"2026-12-19",p_grades:["primary-1"]});
    return writeFails?{error:{message:"activation_failed"}}:{data:"teacher"};
  };
  login("teacher");await recordIntake("",form);assert.equal(calls,0);
  login("admin");writeFails=true;
  assert.match(await recordIntake("",form),/تعذّر تأكيد التفعيل/);
  writeFails=false;
  assert.equal(await recordIntake("",form),"تم تفعيل حساب المدرس.");
  assert.equal(calls,2);
  assert.equal(rows.length,3,"no separate verification write");
});
