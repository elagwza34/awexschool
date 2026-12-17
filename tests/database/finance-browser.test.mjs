import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const base="http://127.0.0.1:54321";
const desktop="http://127.0.0.1:3100";
const publicKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const adminKey=process.env.QA_ADMIN_KEY;
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,base);
assert.equal(process.env.NEXT_PUBLIC_LIVESCHOOL_ENV,"test");
assert.ok(publicKey&&adminKey&&publicKey!==adminKey);
const cfg={auth:{persistSession:false,autoRefreshToken:false}};
const admin=createClient(base,adminKey,cfg);
const db=new pg.Pool({connectionString:"postgresql://postgres:postgres@127.0.0.1:54322/postgres"});
function read(result) {
  if(result.error) throw Error(result.error.message);
  return result.data;
}
async function actor(role) {
  const email=randomUUID()+"@example.test",password="Aa9!"+randomUUID();
  const id=read(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
  await db.query("insert into public.profiles values ($1,$2,'active')",[id,role]);
  await db.query("insert into public.account_roles values ($1,$2)",[id,role]);
  const client=createClient(base,publicKey,cfg);
  read(await client.auth.signInWithPassword({email,password}));
  return {id,email,password,client};
}

test("isolated financial browser, receipt authorization, concurrency and teacher earnings", {timeout:100000}, async ()=>{
  const browser=await chromium.launch();
  try {
    const owner=await actor("owner"),reviewer=await actor("admin"),student=await actor("student"),
      outsider=await actor("student"),teacher=await actor("teacher");
    const course=randomUUID();
    await db.query("insert into public.courses values ($1,'Financial fixture','grade','published',$2)",[course,teacher.id]);
    for(const [user,permissions] of [[owner,["offers","confirm","discounts","refunds","compensation","payouts"]],
      [reviewer,["review","refunds","compensation","payouts"]]]) {
      for(const permission of permissions) read(await owner.client.rpc("finance_delegate",{p_actor:user.id,p_course:course,
        p_permission:permission,p_grant:true,p_reason:"Synthetic test delegation"}));
    }
    read(await owner.client.rpc("finance_enable_course",{p_course:course,p_reason:"Synthetic managed course"}));
    const offer=read(await owner.client.rpc("finance_create_offer",{p_course:course,p_group:null,p_title:"Isolated fixture offer",
      p_kind:"monthly",p_minor:10000,p_days:30,p_grace:0,p_from:new Date(Date.now()-60000).toISOString(),p_until:null,p_access_from:null}));
    read(await owner.client.rpc("finance_transition_offer",{p_offer:offer,p_publish:true,p_reason:"Synthetic offer only"}));
    const method=read(await owner.client.rpc("finance_method",{p_kind:"cash",p_account:"FIXTURE",p_label:"Isolated cash",
      p_instructions:"No money movement",p_enabled:true}));
    const order=read(await student.client.rpc("finance_place_order",{p_offer:offer,p_student:student.id,p_request:randomUUID()}));
    const claim=read(await student.client.rpc("finance_submit_payment",{p_order:order,p_method:method,p_reference:"FIXTURE-1",p_request:randomUUID()}));
    assert.equal(read(await outsider.client.rpc("finance_my_orders")).length,0);
    const duplicateOrder=read(await outsider.client.rpc("finance_place_order",{p_offer:offer,p_student:outsider.id,p_request:randomUUID()}));
    assert.equal((await outsider.client.rpc("finance_submit_payment",{p_order:duplicateOrder,p_method:method,
      p_reference:" fixture-1 ",p_request:randomUUID()})).error?.code,"23505");
    read(await reviewer.client.rpc("finance_review_payment",{p_claim:claim,p_reason:"Synthetic independent review"}));
    const confirm={p_claim:claim,p_confirm:true,p_verified_minor:10000,p_reason:"Synthetic reconciliation"};
    const approvals=await Promise.all(Array.from({length:5},()=>owner.client.rpc("finance_settle_payment",confirm)));
    assert.equal(approvals.filter(r=>read(r)===true).length,1);
    assert.equal(read(await student.client.rpc("finance_learning_access",{p_course:course})),false);
    await db.query("insert into public.course_enrollments values($1,$2,$2,'active')",[course,student.id]);
    assert.equal(read(await student.client.rpc("finance_learning_access",{p_course:course})),true);
    const agreement=read(await owner.client.rpc("finance_agreement",{p_teacher:teacher.id,p_course:course,p_group:null,p_mode:"share",
      p_fixed:null,p_rate:2000,p_start:new Date(Date.now()-120000).toISOString(),p_end:null,p_reason:"Synthetic compensation"}));
    const earning=read(await owner.client.rpc("finance_calculate_earning",{p_agreement:agreement,p_order:order,p_session:null}));
    assert.equal(read(await owner.client.rpc("finance_calculate_earning",{p_agreement:agreement,p_order:order,p_session:null})),earning);
    read(await reviewer.client.rpc("finance_approve_earning",{p_earning:earning,p_reason:"Synthetic earning approval"}));
    assert.equal(Number(read(await teacher.client.rpc("finance_teacher_statement"))[0].amount_minor),2000);
    const refund=read(await student.client.rpc("finance_request_refund",{p_claim:claim,p_minor:2500,p_request:randomUUID(),p_reason:"Synthetic refund"}));
    read(await reviewer.client.rpc("finance_approve_refund",{p_refund:refund,p_reason:"Synthetic approval"}));
    read(await owner.client.rpc("finance_settle_refund",{p_refund:refund,p_reference:"FIXTURE-REFUND",p_reason:"Synthetic settlement"}));
    assert.equal(Number(read(await teacher.client.rpc("finance_teacher_statement"))[0].amount_minor),1500);
    assert.equal(read(await outsider.client.rpc("finance_teacher_statement")).length,0);

    const receipt=`${outsider.id}/${duplicateOrder}/receipt`;
    const bytes=new TextEncoder().encode("%PDF-1.4\n%%EOF");
    const bucket="finance-receipts";
    assert.ok((await outsider.client.storage.from(bucket).upload(receipt,bytes,{contentType:"application/pdf"})).error);
    await db.query("update finance.flags set electronic_receipts=true where id");
    assert.ok((await student.client.storage.from(bucket).upload(receipt,bytes,{contentType:"application/pdf"})).error);
    read(await outsider.client.storage.from(bucket).upload(receipt,bytes,{contentType:"application/pdf"}));
    assert.ok((await student.client.storage.from(bucket).download(receipt)).error);

    const page=await browser.newPage();
    await page.goto(desktop+"/login?next=%2Ffinance");
    await page.locator('[name=email]').fill(student.email);
    await page.locator('[name=password]').fill(student.password);
    await Promise.all([page.waitForURL(desktop+"/account#payments"),page.locator('form button[type=submit]').click()]);
    await page.getByRole("main").getByText("نشط · الدفع مسترد جزئيًا",{exact:true}).waitFor();
    await db.query("update finance.entitlements set starts_at=now()-interval '2 days',ends_at=now()-interval '1 day',grace_ends_at=now()-interval '1 day' where order_id=$1",[order]);
    assert.equal(read(await student.client.rpc("finance_learning_access",{p_course:course})),false);
    await page.reload();
    await page.getByRole("main").getByText("منتهي · الدفع مسترد جزئيًا",{exact:true}).waitFor();
  } finally { await browser.close(); await db.end(); }
});
