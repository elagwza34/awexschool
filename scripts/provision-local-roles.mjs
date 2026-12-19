import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { assertLiveTestEnvironment } from "./live-test.mjs";
import { verifyQaStack } from "./verify-qa-stack.mjs";

// Explicitly disposable Auth store only. Never remove the last administrator to clean up.
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, init) => fetch(url, { ...init, redirect: "error" }) },
};
function read(result) {
  if (result.error || !result.data) throw new Error("Fixture operation failed");
  return result.data;
}
let step = "test environment guard";
async function provision() {
  const env = assertLiveTestEnvironment();
  if (process.env.LIVESCHOOL_EMPTY_QA !== "1" || env.url !== "http://127.0.0.1:54321") throw new Error();
  step = "disposable Supabase identity and service checks";
  await verifyQaStack(env);
  const admin = createClient(env.url, env.secretKey, options);
  step = "empty local Auth and existing grade/subject";
  const { users } = read(await admin.auth.admin.listUsers({ page: 1, perPage: 1 }));
  if (users.length) throw new Error();
  const grade = read(await admin.from("grades").select("id").order("id").limit(1).single()).id;
  const subject = read(await admin.from("subjects").select("id").order("id").limit(1).single()).id;
  const roles = ["admin","admin","manager","support","customer_service","student","student","parent","parent","teacher","teacher"];
  const accounts = new Map();
  for (const role of roles) {
    step = "create local " + role;
    const password = "Qa!" + randomUUID();
    const email = randomUUID() + "@example.test";
    const { user } = read(await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { account_kind: "student", display_name: "Synthetic QA" },
    }));
    if (role !== "student") {
      if (read(await admin.rpc("assign_created_account_role", {
        account_id:user.id, assigned_role:role,
      })) !== true) throw new Error();
    }
    const client = createClient(env.url, env.key, options);
    read(await client.auth.signInWithPassword({ email, password }));
    const assigned = read(await client.from("account_roles").select("role_code").eq("user_id", user.id).single());
    if (assigned.role_code !== role) throw new Error();
    if (!accounts.has(role)) accounts.set(role, []);
    accounts.get(role).push({id:user.id,client});
  }
  step = "create independent relationships";
  const teachers = accounts.get("teacher");
  const students = accounts.get("student");
  const parents = accounts.get("parent");
  read(await admin.from("teacher_profiles").insert(teachers.map(({id},i)=>({
    user_id:id,subject_id:subject,full_name:"QA Teacher "+i,onboarding_details:{grades:[grade]},
  }))).select("user_id"));
  const groups = [randomUUID(), randomUUID()];
  for (const [index,id] of groups.entries()) {
    const student_id = students[index].id;
    const course = read(await admin.from("courses").insert({
      title:"QA boundaries "+index,slug:"qa-"+randomUUID(),track:"arabic",grade_id:grade,subject_id:subject,
      teacher_id:teachers[index].id,status:"published",
    }).select("id").single());
    read(await admin.from("course_enrollments").insert({
      course_id:course.id,student_id,requester_id:student_id,learner_name:"QA Student "+index,status:"pending",
    }).select("course_id").single());
    read(await admin.from("guardian_links").insert({guardian_id:parents[index].id,student_id}).select("student_id").single());
    read(await admin.from("learning_groups").insert({
      id,course_id:course.id,teacher_id:teachers[index].id,name:"QA "+index,capacity:10,
      fee_minor:0,weekday:index+1,starts_at_local:"13:00",active:true,
    }).select("id").single());
    read(await admin.from("group_members").insert({group_id:id,student_id}).select("student_id").single());
  }
  step = "session-level relationship isolation";
  for (const index of [0,1]) {
    const links = read(await parents[index].client.from("guardian_links").select("student_id"));
    if (links.length !== 1 || links[0].student_id !== students[index].id) throw new Error();
    for (const person of [teachers[index],students[index]]) {
      const rows = read(await person.client.from("group_members").select("group_id,student_id").in("group_id",groups));
      if (rows.length !== 1 || rows[0].group_id !== groups[index] || rows[0].student_id !== students[index].id) throw new Error();
    }
  }
  step = "open synthetic group conversation";
  const sender = teachers[0].client;
  const recipient = students[0].client;
  const unrelated = students[1].client;
  const thread = read(await sender.rpc("open_message_thread", {p_kind:"group",p_scope:groups[0]}));
  const permission = async client => {
    const {data,error} = await client.rpc("can_submit_file",{p_thread:thread});
    if (error || typeof data !== "boolean") throw Error();
    return data;
  };
  if (!await permission(recipient) || await permission(unrelated) || await permission(parents[0].client)) throw Error();
  step = "subscribe to the recipient's private Realtime refresh channel";
  await recipient.realtime.setAuth();
  let delivered = false;
  const channel = recipient.channel("liveschool:inbox:"+students[0].id,{config:{private:true}})
    .on("broadcast",{event:"refresh"},()=>{ delivered=true; });
  try {
    await new Promise((resolve,reject)=>{
      const timeout = setTimeout(()=>reject(Error()), 12000);
      channel.subscribe(state=>{
        if (state==="SUBSCRIBED") { clearTimeout(timeout); resolve(); }
        if (["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(state)) { clearTimeout(timeout); reject(Error()); }
      });
    });
    step = "publish synthetic attachment and verify private delivery";
    const request = randomUUID();
    const name = teachers[0].id+"/"+request+".png";
    const content = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cS3sAAAAASUVORK5CYII=","base64");
    read(await admin.storage.from("portal-private").upload(name,content,{contentType:"image/png",upsert:false}));
    if (read(await sender.rpc("submit_portal_file",{p_thread:thread,p_request:request,p_name:name,p_body:"مرفق"})) !== true) throw Error();
    for (let n=0; n<50 && !delivered; n++) await new Promise(resolve=>setTimeout(resolve,200));
    if (!delivered) throw Error();
    const download = read(await recipient.storage.from("portal-private").download(name));
    if (!Buffer.from(await download.arrayBuffer()).equals(content)) throw Error();
    for (const actor of [unrelated,teachers[1].client,parents[0].client,parents[1].client]) {
      const result = await actor.storage.from("portal-private").download(name);
      if (result.data || !result.error || ![400,403,404].includes(Number(result.error.statusCode ?? result.error.status))) throw Error();
    }
  } finally { await recipient.removeChannel(channel); }
  step = "revoke only the newly provisioned synthetic membership";
  read(await admin.from("group_members").delete().eq("group_id",groups[0])
    .eq("student_id",students[0].id).select("group_id").single());
  if (await permission(recipient)) throw Error();
  const denied = await recipient.rpc("send_message",{p_thread:thread,p_request:randomUUID(),p_body:"QA"});
  if (denied.error?.code !== "42501" || denied.data) throw Error();
  step = "close fixture sessions";
  for (const people of accounts.values()) for (const {client} of people) {
    if ((await client.auth.signOut()).error) throw new Error();
  }
  console.log("Local roles and two independent group relationships verified.");
}
try {
  await provision();
} catch {
  console.error("Local QA blocked at " + step + ". If data was created, discard only the disposable instance.");
  process.exitCode = 1;
}
