// Run after npm run build. Both HTTP servers bind only to loopback and use synthetic records.
import { createRequire } from "node:module";
import http from "node:http";
import { chromium } from "playwright";

import assert from "node:assert/strict";
const site = "http://127.0.0.1:31370",
  db = "http://127.0.0.1:31371";
Object.assign(process.env, {
  NODE_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: db,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake",
  SUPABASE_SECRET_KEY: "fake",
  LIVESCHOOL_WEB_ORIGIN: site,
  SITE_LOCK_STORE_DIR: process.cwd() + "/.next/qa-doc-locks",
});
const actor = crypto.randomUUID(),
  reference = crypto.randomUUID(),
  now = new Date().toISOString();
const user = {
  id: actor,
  email: "applicant@example.invalid",
  email_confirmed_at: now,
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: now,
};
const session = {
  access_token: "fake",
  refresh_token: "fake",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
};

const events = [];
const mock = http.createServer(async (req, res) => {
  let data = [],
    url = new URL(req.url, db),
    key = url.pathname.split("/").pop();
  if (key === "teacher_parent_queue")
    data = [{ id: reference, teacher_name: "مدرس تجريبي", email: user.email, requested_at: now }];
  if (key === "qualification_files") data = [{ key: "qa-file", teacher: "مدرس تجريبي", approved: null }];
  if (key === "specialization_history")
    data = [
      {
        id: reference,
        name: "مدرس تجريبي",
        submitted: now,
        subject_name: "رياضيات",
        stage: "الابتدائية",
        grade_name: "الأول",
        accepted: null,
      },
    ];
  if (key === "finance_session_queue")
    data = [
      {
        earning: reference,
        display_name: "مدرس تجريبي",
        course_title: "رياضيات",
        title: "الكسور",
        starts_at: now,
        amount: "25000",
        days: 7,
      },
    ];
  if (key === "finance_report_scopes") data = { people: [], courses: [], grants: [] };
  if (key === "user") data = user;
  if (key === "users") data = { users: [], aud: "authenticated" };
  if (key === "in_app_notifications" && url.searchParams.has("id"))
    data = [{ event_type: "announcement", detail: "إشعار تجريبي", created_at: now }];
  if (key === "class_sessions")
    data = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        title: "حصة الرياضيات",
        status: "scheduled",
        starts_at: now,
        ends_at: now,
        group_id: actor,
        teacher_id: actor,
        learning_groups: { name: "مجموعة الرياضيات", courses: { title: "المقرر" } },
        teacher_profiles: { full_name: "مدرس تجريبي" },
      },
    ];
  if (key === "profiles") data = [{ user_id: actor, status: "active", display_name: "إدارة المدرسة" }];
  if (key === "account_roles") data = [{ role_code: "admin" }];
  if (key === "subjects") data = [{ name: "الرياضيات", id: "math", active: true, grade_subjects: [] }];
  if (key === "grades") data = [{ name: "الصف الأول", id: "one", stage_id: "primary" }];
  if (key === "stages") data = [{ id: "primary", name: "الابتدائية" }];
  if (key === "course_enrollments")
    data = [{ course_id: actor, requester_id: reference, learner_name: "متعلم تجريبي", student_id: null }];
  if (key === "support_requests")
    data = [{ id: reference, title: "استفسار عن الجدول الدراسي", status: "new", created_at: now }];
  if (key === "courses")
    data = [
      {
        id: reference,
        title: "مبادئ الرياضيات",
        status: "published",
        track: "arabic",
        grade_id: "one",
        description: "مقرر تجريبي",
      },
    ];
  if (key === "finance_staff_queue")
    data = [
      {
        claim: reference,
        order_id: actor,
        method: "تحويل",
        payment_state: "pending",
        title: "اشتراك تجريبي",
        payable_minor: 12500,
      },
    ];
  if (key === "learning_groups")
    data = [
      {
        id: reference,
        name: "مجموعة الرياضيات",
        course_id: reference,
        capacity: 20,
        fee_minor: 50000,
        weekday: 1,
        starts_at_local: "10:00",
        active: true,
        courses: { title: "الرياضيات" },
        group_members: [],
        group_join_requests: [],
      },
    ];
  if (key === "group_join_requests")
    data = [
      {
        id: reference,
        student: { display_name: "أحمد محمد" },
        learning_groups: { name: "مجموعة الرياضيات" },
        status: "paid",
        fee_minor: 50000,
        created_at: now,
      },
    ];
  const names = [
    "سلمى أحمد محمود",
    "يوسف خالد علي",
    "مريم عادل حسن",
    "محمد علي عمر",
    "هدى سامح خليل",
    "ياسين أحمد شريف",
    "آية محمد خالد",
    "محمود محمد علي",
  ];
  const apps = names.map((name, i) => ({
    id: reference.slice(0, -1) + i,
    full_name: name,
    email: "teacher" + i + "@example.invalid",
    subject_id: "math",
    details: {
      phone: "0100000000" + i,
      grades: ["one"],
      experience: 3,
      qualification: "بكالوريوس التربية",
      verified_applicant: actor,
      bio: "تدريس الرياضيات للمرحلة الابتدائية",
    },
    created_at: now,
    status: ["pending", "accepted", "rejected"][i % 3],
  }));
  if (key === "teacher_applications") data = apps;
  if (key === "teacher_profile_changes")
    data = apps.map((a) => ({ ...a, teacher_id: actor, qualification: "مؤهل", bio: "مدرس" }));
  if (key === "teacher_intake_records")
    data = apps.map((a) => ({
      kind: "application",
      reference: a.id,
      created_at: now,
      details: { country: "مصر", city: "القاهرة", university: "جامعة القاهرة" },
    }));
  if (key === "save_teacher_review") {
    let raw = "";
    for await (const part of req) raw += part;
    const p = JSON.parse(raw);
    events.unshift({
      application: p.p_application,
      decision: p.p_decision,
      step: p.p_step,
      recorded_at: now,
      event_id: events.length + 1,
      note: p.p_note,
      reviewer: actor,
      reviewer_name: "مدير تجريبي",
    });
    data = events.length;
  }
  if (key === "admin_review_history") data = events;
  if (key === "admin_people_rows") {
    let raw = "";
    for await (const part of req) raw += part;
    const p = JSON.parse(raw);
    data = apps
      .filter(
        (a) =>
          (!p.p_query || a.full_name.includes(p.p_query)) &&
          (!p.p_filter || p.p_filter === "all" || a.status === p.p_filter),
      )
      .map((a) => ({
        id: a.id,
        name: a.full_name,
        email: a.email,
        phone: a.details.phone,
        subject: "الرياضيات",
        stages: "الابتدائية",
        state: a.status,
        registered: a.created_at,
        verified: true,
        roles: "teacher",
        profile: "complete",
      }));
    if (p.p_tab !== "applications") data = data.map((a) => ({ ...a, state: "active", roles: p.p_tab }));
    const offset = Number(url.searchParams.get("offset") || 0);
    if (p.p_tab === "student")
      data = Array.from({ length: 31 }, (_, i) => ({
        ...data[i % 8],
        id: crypto.randomUUID(),
        name: "طالب " + i,
      }));
    if (p.p_tab === "archived") data = data.map((a) => ({ ...a, state: "disabled" }));
    const total = data.length;
    data = data.slice(offset, offset + Number(url.searchParams.get("limit") || 25));
    res.setHeader("content-range", offset + "-" + (offset + data.length - 1) + "/" + total);
  }
  if (!res.hasHeader("content-range") && Array.isArray(data)) res.setHeader("content-range", "*/" + data.length);
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
});
mock.listen(31371, "127.0.0.1");
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, db);
const next = (await import("next")).default,
  app = next({ dev: false, hostname: "127.0.0.1", port: 31370 });
await app.prepare();
const web = http.createServer(app.getRequestHandler());
web.listen(31370, "127.0.0.1");
const browser = await chromium.launch({ headless: true });
let code = 1;
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => (r.request().url().startsWith(site) ? r.continue() : r.abort()));
  await page
    .context()
    .addCookies([
      {
        name: "sb-127-auth-token",
        value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
        url: site,
      },
    ]);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message.slice(0, 150));
    console.error(page.url(), e.message.slice(0, 150));
  });
  page.on("response", (r) => {
    if (r.request().method() === "POST") console.log("POST", r.status(), r.url());
  });
  page.setDefaultTimeout(12000);
  const phase = "after";

  const routes = [
    "/admin",
    "/exam-management",
    "/exams",
    "/finance",
    "/messages",
    "/notifications",
    "/reports",
    "/admin/people?tab=requests",
    "/admin/assignments",
    "/admin/attendance",
    "/admin/catalog",
    "/admin/chat",
    "/admin/content",
    "/admin/curricula",
    "/admin/enrollments",
    "/admin/finance",
    "/admin/group-requests",
    "/admin/groups",
    "/admin/integrations",
    "/admin/people",
    "/admin/permissions",
    "/admin/remedial-classes",
    "/admin/schedule",
    "/admin/search",
    "/admin/service",
    "/admin/settings",
    "/admin/structure",
    "/admin/system",
    "/admin/teacher-applications",
    "/admin/teachers",
    "/admin/team",
    "/admin/users",
    "/exams/11111111-1111-4111-8111-111111111111",
    "/admin/learn/11111111-1111-4111-8111-111111111111",
    "/admin/attendance/sessions/11111111-1111-4111-8111-111111111111",
    "/admin/people?tab=student",
    "/admin/people?tab=parent",
    "/admin/people?tab=admin",
    "/admin/people?tab=teacher",
    "/admin/people?tab=archived",
    "/admin/people?tab=teacher&view=applications",
    "/admin/people?tab=teacher&view=reviews",
    "/admin/people?tab=teacher&view=cooperation",
    "/admin/people?tab=teacher&view=finance",
    "/admin/groups?tab=requests",
    "/admin/groups?tab=allocation",
    "/admin/catalog?tab=review",
    "/admin/catalog?tab=archived",
    "/admin/catalog?tab=enrollments",
    "/admin/catalog?track=languages",
    "/admin/structure?tab=grades",
    "/admin/structure?tab=subjects",
    "/admin/attendance?tab=students",
    "/admin/attendance?tab=teachers",
    "/admin/attendance?tab=rules",
    "/admin/attendance?tab=reports",
    "/exam-management?tab=exams",
    "/exam-management?tab=grading",
    "/exam-management?tab=reports",
    "/exam-management?tab=permissions",
    "/finance?tab=orders",
    "/finance?tab=claims",
    "/finance?tab=operations",
    "/finance?tab=reports",
    "/reports?domain=operations",
    "/reports?domain=finance",
    "/reports?domain=academic",
    "/reports?domain=executive",
    "/admin/search?q=QA",
    "/account",
    "/notifications?notice=11111111-1111-4111-8111-111111111111",
  ];
  for (const role of ["teacher", "student", "parent", "manager", "support", "customer_service"])
    routes.push("/admin/permissions?role=" + role);
  const results = [];
  for (const route of routes) {
    const url = site + route;
    const response = await page.goto(url, { waitUntil: "load" });
    await page.waitForTimeout(240);
    await page
      .locator("h1")
      .first()
      .waitFor({ timeout: 1800 })
      .catch(() => {});
    const actual = new URL(page.url()).pathname;
    const title = await page
      .locator("h1")
      .first()
      .textContent({ timeout: 180 })
      .catch(() => "");
    const check = {
      route,
      actual,
      title,
      status: response.status(),
      overflow: [],
      widths: [],
      screens: [],
      controls: await page.locator("main button,main input,main a").count(),
    };
    for (const width of [375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
      const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (excess > 1) check.overflow.push([width, excess]);
      check.widths.push(width);
      if (
        (width === 1440 || width === 375) &&
        actual === route.split("?")[0] &&
        (!title || !title.includes("could"))
      ) {
        const name = route.slice(1).replace(/[^a-z0-9-]/gi, "-") + "-" + width + ".jpg";
        await page.screenshot({
          path: "docs/admin-design-system/" + phase + "/" + name,
          type: "jpeg",
          quality: 77,
        });
        check.screens.push(name);
      }
    }
    results.push(check);
    console.log(route, actual, title?.slice(0, 26), JSON.stringify(check.overflow));
  }
  await (
    await import("node:fs/promises")
  ).writeFile("docs/admin-design-system/" + phase + ".json", JSON.stringify(results, null, 2));
  const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
  await page.addInitScript({path:axe});
  const issues=[];
  for (const route of [
    "/admin/catalog",
    "/admin/catalog?tab=enrollments",
    "/admin/groups",
    "/admin/structure",
    "/admin/service",
    "/finance?tab=claims",
  ]) {
    await page.goto(site + route, { waitUntil: "networkidle" });
    for (const width of [375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 780 });
      const trigger = page.locator(".admin-actions button").first();
      await trigger.waitFor();
      assert.equal(await trigger.evaluate((b) => getComputedStyle(b.closest("td")).position), "sticky");
      const address = page.url();
      await trigger.focus();
      await page.keyboard.press("Enter");
      const dialog = page.locator("[data-admin-dialog]").last();
      await dialog.waitFor();
      await page.waitForTimeout(240);
      assert.ok(
        await dialog.evaluate(
          (d) =>
            d.contains(document.activeElement) &&
            d.scrollWidth <= d.clientWidth + 1 &&
            d.offsetHeight <= innerHeight &&
            getComputedStyle(d).direction === "rtl",
        ),
        route + " " + width,
      );
      if (width === 1440) {
        const checks=await dialog.evaluate(async root=>(await window.axe.run(root,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
        if(checks.length)issues.push({route,checks});
      }
      if (width === 375 || width === 1440)
        await page.screenshot({
          path:
            "docs/admin-design-system/after/modal-" +
            route.slice(1).replace(/[^a-z0-9-]/gi, "-") +
            "-" +
            width +
            ".jpg",
          type: "jpeg",
          quality: 80,
        });
      if (route.includes("enrollments")) assert.ok(await dialog.locator("[value=active]").isDisabled());
      if (route.includes("claims") && width === 375) {
        await dialog.locator("[name=p_reason]").fill("اختبار مغادرة النموذج");
        page.once("dialog", (d) => d.dismiss());
        await page.keyboard.press("Escape");
        assert.ok(await dialog.isVisible());
        page.once("dialog", (d) => d.accept());
      }
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(page.url(), address);
      await page.waitForFunction((b) => b === document.activeElement, await trigger.elementHandle(), {
        timeout: 2000,
      });
      assert.ok(await trigger.evaluate((b) => b === document.activeElement));
    }
    console.log("modal OK", route);
  }
  await page.goto(site + "/admin/service", { waitUntil: "networkidle" });
  await page.locator(".admin-toolbar input[type=search]").fill("جدول");
  await page.waitForURL((u) => u.searchParams.get("q") === "جدول");
  await page.locator(".admin-toolbar select").last().selectOption("10");
  await page.waitForURL((u) => u.searchParams.get("size") === "10");
  await page.locator(".admin-grid thead button").first().click();
  await page.waitForURL(
    (u) =>
      u.searchParams.get("sort") === "title" && u.searchParams.get("size") === "10" && u.searchParams.has("q"),
  );
  assert.deepEqual(
    results.filter((r) => r.overflow.length || r.status !== 200),
    [],
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(issues, []);
  await page.context().clearCookies();
  for (const path of [
    "/admin",
    "/admin/permissions",
    "/admin/people",
    "/admin/catalog",
    "/admin/service",
    "/finance",
  ]) {
    await page.goto(site + path);
    assert.equal(new URL(page.url()).pathname, "/login");
  }
  console.log("unauthenticated access denied");
  code = 0;
} catch (e) {
  console.error(e.stack.slice(0, 640));
} finally {
  await browser.close();
  web.close();
  mock.close();
  await app.close();
}
process.exit(code);
