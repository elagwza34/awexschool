import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const base = "http://127.0.0.1:54321";
const origin = "http://127.0.0.1:3100";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.QA_ADMIN_KEY;
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, base);
assert.equal(process.env.NEXT_PUBLIC_LIVESCHOOL_ENV, "test");
assert.ok(key && secret && key !== secret);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(base, secret, options);
const db = new pg.Pool({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });

function read(result) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
async function actor(role) {
  const email=randomUUID()+"@example.test", password="Aa9!"+randomUUID();
  const id=read(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
  await db.query("insert into public.profiles values ($1,$2,'active')",[id,role]);
  await db.query("insert into public.account_roles values ($1,$2)",[id,role]);
  const client=createClient(base,key,options);
  read(await client.auth.signInWithPassword({email,password}));
  return {id,email,password,client};
}

test("real isolated exam browser workflow, timing, and concurrent requests", {timeout: 90000}, async () => {
  const browser=await chromium.launch();
  try {
    const teacher=await actor("teacher"), student=await actor("student"), outsider=await actor("student");
    const course=randomUUID();
    await db.query("insert into public.courses values($1,'Exam course','grade','published',$2)",[course,teacher.id]);
    await db.query("insert into public.course_enrollments values($1,$2,$2,'active')",[course,student.id]);
    const settings={ title:"Exam acceptance", instructions:"Fixture instructions", duration_seconds:300, pass_percent:60,
      opens_at:new Date(Date.now()-60000).toISOString(), closes_at:new Date(Date.now()+300000).toISOString() };
    const questions=[{kind:"single",prompt:"Fixture question",options:["Incorrect choice","Correct choice"],answer_key:[1],points:2}];
    const version=read(await teacher.client.rpc("exam_save_draft",{p_exam:null,p_course:course,p_group:null,p_settings:settings,p_questions:questions}));
    read(await teacher.client.rpc("exam_transition",{p_version:version,p_state:"published"}));
    const exam=read(await teacher.client.rpc("exam_staff_versions"))[0].exam;
    const starts=await Promise.all(Array.from({length:6},()=>student.client.rpc("exam_begin",{p_exam:exam})));
    const attempt=read(starts[0]);
    assert.ok(starts.every((result)=>read(result)===attempt));
    assert.equal(read(await outsider.client.rpc("exam_attempt_view",{p_attempt:attempt})),null);
    assert.equal(read(await outsider.client.rpc("exam_staff_preview",{p_version:version})),null);
    assert.equal(read(await student.client.rpc("exam_expire",{p_attempt:attempt})),null);
    const page=await browser.newPage();
    await page.goto(origin+"/login?next=%2Fexams");
    await page.locator('[name=email]').fill(student.email);
    await page.locator('[name=password]').fill(student.password);
    await Promise.all([page.waitForURL(origin+"/exams"),page.locator("form button[type=submit]").click()]);
    await page.goto(origin+"/exams/"+attempt);
    assert.ok(!(await page.content()).includes("answer_key"));
    await page.getByRole("radio",{name:"Correct choice",exact:true}).check();
    await page.getByText("تم حفظ الإجابات.", { exact:true }).waitFor();
    const saved = read(await student.client.rpc("exam_attempt_view",{p_attempt:attempt}));
    assert.deepEqual(saved.questions[0].response,[1]);
    await page.reload();
    await expect(page.getByRole("radio",{name:"Correct choice",exact:true})).toBeChecked();
    const submissions=await Promise.all(Array.from({length:6},()=>student.client.rpc("exam_submit",{p_attempt:attempt})));
    assert.ok(submissions.every((result)=>read(result)===read(submissions[0])));
    assert.equal(read(await student.client.rpc("exam_results")).length,0);
    assert.equal(read(await teacher.client.rpc("exam_release",{p_attempt:attempt})),1);
    const result=read(await student.client.rpc("exam_results"))[0];
    assert.equal(result.score,2);
    assert.equal(result.passed,true);
    const timingVersion=read(await teacher.client.rpc("exam_save_draft",{p_exam:null,p_course:course,p_group:null,
      p_settings:{...settings,duration_seconds:1},p_questions:questions}));
    read(await teacher.client.rpc("exam_transition",{p_version:timingVersion,p_state:"published"}));
    const timingExam=read(await teacher.client.rpc("exam_staff_versions")).find((row)=>row.version===timingVersion).exam;
    const timingAttempt=read(await student.client.rpc("exam_begin",{p_exam:timingExam}));
    await db.query("select pg_sleep(1.1)");
    assert.equal(read(await student.client.rpc("exam_save_answer",{p_attempt:timingAttempt,p_ordinal:1,p_sequence:1,p_response:[1]})),false);
    await db.query("select academic.finalize_due()");
    assert.ok(read(await student.client.rpc("exam_attempt_view",{p_attempt:timingAttempt})).submitted_at);
  } finally { await browser.close(); await db.end(); }
});
