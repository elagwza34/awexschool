import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";
import pg from "pg";

const base = "http://127.0.0.1:54321";
const web = "http://127.0.0.1:3100";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const adminKey = process.env.QA_ADMIN_KEY;
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, base);
assert.equal(process.env.NEXT_PUBLIC_LIVESCHOOL_ENV, "test");
assert.ok(key && adminKey && key !== adminKey);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(base, adminKey, options);
const db = new pg.Pool({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
const value = (result) => {
  if (result.error) throw new Error(result.error.message);
  return result.data;
};
const inbox = (id) => "liveschool:inbox:" + id;

async function actor(role) {
  const email = randomUUID() + "@example.test";
  const password = "Aa9!" + randomUUID();
  const user = value(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user;
  await db.query("insert into public.profiles values ($1,$2,'active')", [user.id, "QA " + role]);
  await db.query("insert into public.account_roles values ($1,$2)", [user.id, role]);
  const client = createClient(base, key, options);
  const session = value(await client.auth.signInWithPassword({ email, password })).session;
  await client.realtime.setAuth(session.access_token);
  return { id: user.id, email, password, client };
}

function join(client, topic, receive) {
  return new Promise((resolve) => {
    const channel = client.channel(topic, { config: { private: true } }).on("broadcast", { event: "refresh" }, receive);
    channel.subscribe((status) => resolve({ channel, status }), 12000);
  });
}

async function browserLogin(browser, account) {
  const page = await browser.newPage();
  await page.goto(web + "/login?next=%2Fmessages");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await Promise.all([page.waitForURL(web + "/messages"), page.locator('form button[type="submit"]').click()]);
  return page;
}

test("authenticated browser sends through real Supabase, receives over WebSocket, and loses revoked access", { timeout: 100_000 }, async () => {
  const actors = [];
  let browser;
  try {
    const student = await actor("student");
    const teacher = await actor("teacher");
    const outsider = await actor("parent");
    actors.push(student, teacher, outsider);
    const course = randomUUID();
    await db.query("insert into public.courses values($1,'Realtime fixture','fixture-grade','published',$2)", [course, teacher.id]);
    await db.query("insert into public.course_enrollments values($1,$2,$2,'active')", [course, student.id]);

    const received = [];
    const capture = ({ payload }) => received.push(payload);
    const own = await join(teacher.client, inbox(teacher.id), capture);
    assert.equal(own.status, "SUBSCRIBED");
    let outsiderSignals = 0;
    const other = await join(outsider.client, inbox(teacher.id), () => { outsiderSignals++; });
    assert.equal(other.status, "CHANNEL_ERROR");

    browser = await chromium.launch();
    const studentPage = await browserLogin(browser, student);
    const teacherPage = await browserLogin(browser, teacher);
    await teacherPage.waitForFunction(() => !document.body.textContent.includes("يتم تحديث المحادثات دوريًا."));
    const contacts = studentPage.getByText("محادثة جديدة", { exact: true });
    await contacts.click();
    await studentPage.getByRole("button", { name: "QA teacher · Realtime fixture" }).click();
    await studentPage.waitForURL((url) => url.searchParams.has("thread"));
    const thread = new URL(studentPage.url()).searchParams.get("thread");
    const message = "Realtime isolated fixture " + randomUUID();
    const unread = async () => {
      const rows = value(await teacher.client.rpc("messaging_thread_list"));
      return Number(rows.find(row => row.id === thread).unread);
    };
    const waitForSignal = async () => {
      for (let i = 0; i < 100 && !received.length; i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.ok(received.length, "no private WebSocket refresh received");
      for (const payload of received) assert.deepEqual(payload, {});
    };
    received.length = 0;
    await studentPage.getByLabel("رسالتك").fill(message);
    await studentPage.getByRole("button", { name: "إرسال", exact: true }).click();
    await waitForSignal();
    assert.equal(await unread(), 1);
    const persisted = value(await teacher.client.from("chat_messages").select("body").eq("thread_id", thread));
    assert.deepEqual(persisted, [{ body: message }]);
    await teacherPage.getByRole("link", { name: /QA student · Realtime fixture/ }).waitFor({ timeout: 10000 });
    await teacherPage.getByRole("link", { name: /QA student · Realtime fixture/ }).click();
    await teacherPage.getByText(message, { exact: true }).waitFor();
    assert.equal(outsiderSignals, 0);
    assert.equal(value(await outsider.client.from("chat_messages").select("id").eq("thread_id", thread)).length, 0);
    assert.equal(value(await outsider.client.from("in_app_notifications").select("id")).length, 0);
    await teacherPage.reload();
    await teacherPage.getByText(message, { exact: true }).waitFor();
    assert.equal(await unread(), 0);
    await teacher.client.removeChannel(own.channel);
    await teacher.client.realtime.disconnect();
    const resumed = await join(teacher.client, inbox(teacher.id), capture);
    assert.equal(resumed.status, "SUBSCRIBED");
    received.length = 0;
    const second = "After reconnect " + randomUUID();
    value(await student.client.rpc("send_message", { p_thread: thread, p_request: randomUUID(), p_body: second }));
    await waitForSignal();
    await teacherPage.getByText(second, { exact: true }).waitFor();
    assert.equal(outsiderSignals, 0);
    await db.query("update public.profiles set status='disabled' where user_id=$1", [teacher.id]);
    assert.equal(value(await teacher.client.from("chat_messages").select("id").eq("thread_id", thread)).length, 0);
    const suspended = await teacher.client.rpc("send_message", { p_thread: thread, p_request: randomUUID(), p_body: "Suspended" });
    assert.equal(suspended.error?.code, "42501");
    await db.query("update public.profiles set status='active' where user_id=$1", [teacher.id]);
    assert.equal(value(await teacher.client.from("chat_messages").select("id").eq("thread_id", thread)).length, 2);
    await db.query("update public.course_enrollments set status='declined' where course_id=$1", [course]);
    assert.equal(value(await teacher.client.from("chat_messages").select("id").eq("thread_id", thread)).length, 0);
    const blocked = await student.client.rpc("send_message", { p_thread: thread, p_request: randomUUID(), p_body: "Denied after relationship revocation" });
    assert.equal(blocked.error?.code, "42501");
    await teacherPage.reload();
    await teacherPage.getByText("المحادثة غير متاحة.", { exact: true }).waitFor();
    assert.equal(await teacherPage.getByText(message, { exact: true }).count(), 0);
    await studentPage.goto(web + "/messages");
    await studentPage.getByText("طلب دعم جديد", { exact: true }).click();
    await studentPage.getByLabel("عنوان الطلب").fill("Synthetic authenticated ticket");
    await studentPage.getByLabel("تفاصيل الطلب").fill("Synthetic details for the test runner.");
    await studentPage.getByRole("button", { name: "إرسال طلب الدعم", exact: true }).click();
    await studentPage.waitForURL((url) => url.searchParams.has("ticket"));
    await studentPage.getByRole("heading", { name: "Synthetic authenticated ticket" }).waitFor();
    const isolatedTickets = value(await outsider.client.rpc("messaging_tickets"));
    assert.equal(isolatedTickets.length, 0);
    const job = await db.query("select active from cron.job where jobname='liveschool-session-reminders'");
    assert.equal(job.rows[0]?.active, true);
  } finally {
    if (browser) await browser.close();
    await Promise.all(actors.map(({ client }) => client.removeAllChannels()));
    await db.end();
  }
});
