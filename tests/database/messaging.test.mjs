import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";

const url = new URL(process.env.LIVESCHOOL_MESSAGING_TEST_DATABASE_URL ?? "postgresql://postgres@127.0.0.1:56421/messaging");
if (url.hostname !== "127.0.0.1" || url.port !== "56421" || !/^\/messaging(?:_v\d+)?$/.test(url.pathname)) {
  throw new Error("Messaging SQL tests require the isolated local fixture database.");
}
const pool = new pg.Pool({ connectionString: url.href });
const roles = ["owner", "admin", "manager", "customer_service", "support", "teacher", "student", "parent", "student", "parent"];
const users = roles.map(() => randomUUID());
const [owner, admin, manager, service, support, teacher, student, parent, unrelated, unrelatedParent] = users;
const course = randomUUID();
const group = randomUUID();
const ticket = randomUUID();

async function as(actor, sql, params = [], realtimeActor = actor) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claim.sub',$1,true), set_config('realtime.topic',$2,true)", [actor, "liveschool:inbox:" + realtimeActor]);
    const result = await client.query(sql, params);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

const denied = { code: "42501" };
const open = async (actor, kind, scope = null, person = null) => (
  await as(actor, "select public.open_message_thread($1,$2,$3) as id", [kind, scope, person])
).rows[0].id;

test("production migration enforces eight-role isolation, retry safety, and notification permissions", async () => {
  try {
    for (const [index, actor] of users.entries()) {
      await pool.query("insert into public.profiles values ($1,$2,'active')", [actor, "Fixture " + roles[index]]);
      await pool.query("insert into public.account_roles values ($1,$2)", [actor, roles[index]]);
      await pool.query("insert into auth.users values ($1,$2,now())", [actor, actor+"@fixture.test"]);
    }
    await pool.query("insert into public.courses values ($1,'Fixture course','fixture-grade','published',$2)", [course, teacher]);
    await pool.query("insert into public.course_enrollments values ($1,$2,$2,'active')", [course, student]);
    await pool.query("insert into public.guardian_links values ($1,$2),($3,$4)", [parent, student, unrelatedParent, unrelated]);
    await pool.query("insert into public.learning_groups values ($1,$2,true,'Fixture group',$3)", [group, teacher, course]);
    await pool.query("insert into public.group_members values ($1,$2)", [group, student]);
    await pool.query("insert into public.support_requests(id,title,details,requester_id,status,service_category,assigned_staff_id,escalated_manager_id) values ($1,'Fixture ticket','Fixture description',$2,'in-progress','general',$3,$4)", [ticket, student, service, manager]);

    const ticketKey = randomUUID();
    const ticketSql = "select public.messaging_open_ticket($1,'Fixture request','Fixture detail') as id";
    const fresh = (await as(parent,ticketSql,[ticketKey])).rows[0].id;
    assert.equal((await as(parent,ticketSql,[ticketKey])).rows[0].id,fresh);
    assert.equal((await as(parent,"select id from public.messaging_tickets() where id=$1",[fresh])).rowCount,1);
    assert.equal((await as(support,"select id from public.messaging_tickets() where id=$1",[fresh])).rowCount,0);

    const thread = await open(student, "academic", course, teacher);
    assert.equal(await open(teacher, "academic", course, student), thread);
    const guardianThread = await open(teacher, "academic", course, parent);
    assert.equal(await open(parent, "academic", course, teacher), guardianThread);
    for (const actor of [unrelated, unrelatedParent, owner, admin]) await assert.rejects(open(actor, "academic", course, teacher), denied);
    await assert.rejects(open(student, "academic", course, unrelated), denied);
    for (const actor of [parent, unrelated, unrelatedParent, owner, admin]) await assert.rejects(open(actor, "group", group), denied);
    const groupThread = await open(student, "group", group);
    assert.equal(await open(teacher, "group", group), groupThread);

    const request = randomUUID();
    const sends = await Promise.all(Array.from({ length: 5 }, () =>
      as(student, "select public.send_message($1,$2,'concurrent retry') as id", [thread, request]),
    ));
    assert.equal(new Set(sends.map(({ rows }) => rows[0].id)).size, 1);
    const id = sends[0].rows[0].id;
    await assert.rejects(as(student, "select public.send_message($1,$2,$3)", [thread, randomUUID(), "\n\t"]), { code: "22023" });
    assert.equal((await as(teacher, "select id from public.chat_messages where thread_id=$1", [thread])).rowCount, 1);
    for (const actor of [parent, unrelated, owner, admin, manager, service, support]) {
      assert.equal((await as(actor, "select id from public.chat_messages where thread_id=$1", [thread])).rowCount, 0);
      await assert.rejects(as(actor, "select public.send_message($1,$2,'denied')", [thread, randomUUID()]), denied);
    }
    await assert.rejects(as(student, "insert into public.chat_messages(thread_id,sender_id,body) values($1,$2,'forged')", [thread, teacher]), denied);
    assert.equal((await as(teacher, "select id from public.in_app_notifications where source_id=$1 and read_at is null", [id])).rowCount, 1);
    assert.equal((await as(parent, "select id from public.in_app_notifications where source_id=$1", [id])).rowCount, 0);
    const signals = await as(teacher, "select * from realtime.messages");
    assert.ok(signals.rowCount > 0);
    assert.ok(signals.rows.every((row) => row.topic === "liveschool:inbox:" + teacher && !Object.keys(row.payload).length));
    assert.equal((await as(parent, "select topic from realtime.messages where topic=$1", ["liveschool:inbox:" + teacher], teacher)).rowCount, 0);
    const unread = async () => Number((await as(teacher,
      "select unread from public.messaging_thread_list() where id=$1", [thread])).rows[0].unread);
    assert.equal(await unread(), 1);
    await as(teacher, "select public.mark_message_thread_read($1,$2)", [thread, id]);
    assert.equal(await unread(), 0);
    assert.equal((await as(teacher, "select id from public.in_app_notifications where source_id=$1 and read_at is not null", [id])).rowCount, 1);
    assert.equal((await as(teacher, "select * from public.messaging_thread_history($1,null,null)", [thread])).rowCount, 1);
    assert.equal((await as(unrelated, "select * from public.messaging_thread_history($1,null,null)", [thread])).rowCount, 0);
    const burst = await Promise.allSettled(Array.from({ length: 20 }, () =>
      as(student, "select public.send_message($1,$2,'rate limit fixture')", [groupThread, randomUUID()]),
    ));
    assert.equal(burst.filter((result) => result.status === "fulfilled").length, 19);
    assert.equal(burst.filter((result) => result.status === "rejected" && result.reason.message === "messaging_rate_limit").length, 1);

    const administration = await open(student, "administration");
    assert.equal(await open(student, "administration"), administration);
    assert.ok((await as(owner, "select id from public.message_administration_queue() where id=$1", [administration])).rowCount);
    assert.equal((await as(owner, "select id from public.chat_threads where id=$1", [administration])).rowCount, 0);
    await assert.rejects(as(manager, "select public.assign_message_case($1,$2)", [administration, admin]), denied);
    await as(owner, "select public.assign_message_case($1,$2)", [administration, admin]);
    assert.equal((await as(admin, "select id from public.chat_threads where id=$1", [administration])).rowCount, 1);
    assert.equal((await as(owner, "select id from public.chat_threads where id=$1", [administration])).rowCount, 0);

    for (const actor of [student, service, manager]) assert.equal((await as(actor, "select * from public.messaging_ticket_history($1,null,null)", [ticket])).rowCount, 1);
    for (const actor of [support, owner, admin, unrelated]) assert.equal((await as(actor, "select * from public.messaging_ticket_history($1,null,null)", [ticket])).rowCount, 0);
    await assert.rejects(as(unrelated, "select public.messaging_reply_to_ticket($1,$2,'denied')", [ticket, randomUUID()]), denied);
    await as(student, "select public.messaging_reply_to_ticket($1,$2,'fixture reply')", [ticket, randomUUID()]);
    assert.equal((await as(service, "select id from public.in_app_notifications where source_id=$1", [ticket])).rowCount, 1);
    await as(manager, "select public.messaging_reply_to_ticket($1,$2,'escalated reply')", [ticket, randomUUID()]);
    assert.equal((await as(student, "select id from public.in_app_notifications where source_id=$1", [ticket])).rowCount, 1);

    // Positive control, then independently remove assignment, category and active status.
    const serviceReply = () => as(service, "select public.messaging_reply_to_ticket($1,$2,'case update')", [ticket, randomUUID()]);
    const serviceHistory = () => as(service, "select * from public.messaging_ticket_history($1,null,null)", [ticket]);
    await serviceReply();
    const visible = (await serviceHistory()).rowCount;
    assert.ok(visible > 1);
    for (const [field, change, restore] of [
      ["assigned_staff_id", support, service],
      ["service_category", "technical", "general"],
    ]) {
      await pool.query("update public.support_requests set " + field + "=$1 where id=$2", [change, ticket]);
      assert.equal((await serviceHistory()).rowCount, 0);
      await assert.rejects(serviceReply(), denied);
      await pool.query("update public.support_requests set " + field + "=$1 where id=$2", [restore, ticket]);
      assert.equal((await serviceHistory()).rowCount, visible);
    }
    await pool.query("update public.profiles set status='disabled' where user_id=$1", [service]);
    assert.equal((await serviceHistory()).rowCount, 0);
    await assert.rejects(serviceReply(), denied);
    await pool.query("update public.profiles set status='active' where user_id=$1", [service]);
    assert.equal((await serviceHistory()).rowCount, visible);
    await assert.rejects(as(service, "select public.assign_message_case($1,$2)", [administration, service]), denied);
    await assert.rejects(as(service, "select public.publish_in_app_announcement('user',$1,'denied',$2)", [student, randomUUID()]), denied);
    await assert.rejects(as(service, "update public.account_roles set role_code='admin' where user_id=$1", [service]), denied);
    assert.equal((await pool.query("select role_code from public.account_roles where user_id=$1", [service])).rows[0].role_code, "customer_service");

    await assert.rejects(as(manager, "select public.publish_in_app_announcement('user',$1,'denied',$2)", [student, randomUUID()]), denied);
    for (const [publisher, audience, target, expected] of [
      [owner, "user", student, 1], [admin, "role", "parent", 2], [owner, "grade", "fixture-grade", 1], [admin, "group", group, 2],
    ]) {
      const command = "select public.publish_in_app_announcement($1,$2,'fixture announcement',$3) as added";
      const key = randomUUID();
      assert.equal((await as(publisher, command, [audience, target, key])).rows[0].added, expected);
      assert.equal((await as(publisher, command, [audience, target, key])).rows[0].added, 0);
    }

    const assignment = randomUUID();
    const session = randomUUID();
    const application = randomUUID();
    await pool.query("insert into public.course_assignments values ($1,$2)", [assignment, course]);
    await pool.query("insert into public.course_assignment_submissions values ($1,$2,'fixture submission')", [assignment, student]);
    await pool.query("insert into public.class_sessions values ($1,$2,'fixture session',now()+interval '20 minutes',now()+interval '50 minutes','scheduled')", [session, teacher]);
    await pool.query("insert into public.session_roster_entries values ($1,$2)", [session, student]);
    await pool.query("select liveschool_internal.notify_upcoming_sessions()");
    await pool.query("select liveschool_internal.notify_upcoming_sessions()");
    await pool.query("update public.class_sessions set title='new session title' where id=$1", [session]);
    await pool.query("update public.class_sessions set status='cancelled' where id=$1", [session]);
    await pool.query("insert into public.session_attendance values ($1,$2,'present')", [session, student]);
    await pool.query("insert into public.teacher_applications values ($1,$2,'pending')", [application, student]);
    await pool.query("update public.teacher_applications set status='accepted' where id=$1", [application]);
    const studentEvents = await as(student, "select event_type from public.in_app_notifications where source_id=any($1::uuid[])", [[assignment, session, application]]);
    assert.deepEqual(studentEvents.rows.map(({ event_type }) => event_type).sort(), [
      "assignment_new", "attendance_changed", "session_cancelled", "session_changed", "session_upcoming", "teacher_application",
    ]);
    assert.equal((await as(teacher,"select event_type from public.in_app_notifications where source_id=$1 and event_type='assignment_submitted'",[assignment])).rowCount,1);
    assert.equal((await as(parent,"select event_type from public.in_app_notifications where source_id=$1",[assignment])).rowCount,1);
    assert.equal((await as(unrelatedParent,"select event_type from public.in_app_notifications where source_id=$1",[assignment])).rowCount,0);
    await assert.rejects(as(student,"update public.in_app_notifications set read_at=null"), denied);
    const [first, second] = (await as(student,
      "select id from public.in_app_notifications where read_at is null order by id limit 2")).rows;
    const markOne = "select public.mark_notifications_read($1) as changed";
    assert.equal((await as(unrelated, markOne, [first.id])).rows[0].changed, 0);
    assert.equal((await as(student, markOne, [first.id])).rows[0].changed, 1);
    assert.equal((await as(student, markOne, [first.id])).rows[0].changed, 0);
    assert.equal((await as(student, "select id from public.in_app_notifications where id=$1 and read_at is null", [second.id])).rowCount, 1);
    assert.equal((await as(student,"select public.mark_notifications_read() as count")).rows[0].count > 0,true);
    assert.equal((await as(student,"select id from public.in_app_notifications where read_at is null and source_id=any($1::uuid[])",[[assignment,session]])).rowCount,0);

    await pool.query("delete from public.guardian_links where guardian_id=$1", [parent]);
    assert.equal((await as(parent,"select event_type from public.in_app_notifications where source_id=$1",[assignment])).rowCount,0);
    await pool.query("delete from public.group_members where group_id=$1 and student_id=$2", [group, student]);
    await pool.query("update public.course_enrollments set status='declined' where course_id=$1", [course]);
    assert.equal((await as(student,"select event_type from public.in_app_notifications where source_id=$1 and event_type='enrollment_declined'",[course])).rowCount,1);
    await pool.query("update public.profiles set status='disabled' where user_id=$1", [admin]);
    for (const [actor, scope] of [[student, thread], [parent, guardianThread], [student, groupThread], [admin, administration]]) {
      assert.equal((await as(actor, "select id from public.chat_threads where id=$1", [scope])).rowCount, 0);
      await assert.rejects(as(actor, "select public.send_message($1,$2,'revoked')", [scope, randomUUID()]), denied);
    }
    assert.equal((await as(teacher, "select id from public.in_app_notifications where source_id=$1", [id])).rowCount, 0);
  } finally {
    await pool.end();
  }
});
