import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

import { grades, stages } from "../src/features/catalog/mock-data";
import { catalogJourneys } from "./catalog-journeys";

const catalog = {
  "/rest/v1/site_settings": [{ social_links: { whatsapp: "https://wa.me/201033150405" } }],
  "/rest/v1/stages": stages.map(({ id, name }) => ({ id, name, image_path: null })),
  "/rest/v1/courses": grades.flatMap(grade => ["languages", "arabic"].flatMap(track => [1, 2].map(index => ({
    id: [grade.id, track, index].join("-"), grade_id: grade.id, track, subject_id: "math",
    title: grade.id === "primary-4" && track === "arabic" && index === 1 ? "أصدقاء الأرقام" : [grade.name, track, index].join(" "),
    description: "Synthetic course", grades: { name: grade.name }, subjects: { name: "الرياضيات" },
    teacher_profiles: null, cover_path: null,
  })))),
  "/rest/v1/subjects": [{ id: "math", name: "الرياضيات" }],
  "/rest/v1/grades": grades.map(({ id, name, stageId }) => ({ id, name, stage_id: stageId, image_path: null })),
};
const applicant = {
  id: "11111111-1111-4111-8111-111111111111", email: "applicant@example.test",
  email_confirmed_at: "2026-11-30T12:00:00Z", aud: "authenticated", role: "authenticated",
  app_metadata: {}, user_metadata: {},
};
let portal: { role: string; active: boolean } | undefined;
const examId = "20000000-0000-4000-8000-000000000001";
const attemptId = "20000000-0000-4000-8000-000000000002";
const fixtureAttempt = {
  id: attemptId, title: "اختبار تجريبي", instructions: "اختر الإجابة", submitted_at: null,
  server_time: "2026-12-16T10:00:00Z", deadline: "2026-12-16T11:00:00Z",
  questions: [{ number: 1, prompt: "اختر إجابة واحدة", kind: "single", options: ["خيار أول", "خيار ثان"], points: 1, sequence: null, response: null }],
};
const family = ["30000000-0000-4000-8000-000000000001", "30000000-0000-4000-8000-000000000002"]
  .map((student_id, i) => ({ student_id, profiles: { display_name: "Learner " + (i + 1), status: "active" } }));
let linked = family;
let financeOrder: Record<string, unknown> | undefined;
let statementUnavailable = false;
const rpcCalls: string[] = [];
const fixtures = createServer((request, response) => {
  const { pathname: path, searchParams } = new URL(request.url ?? "/", "http://127.0.0.1");
  const secondCourse = catalog["/rest/v1/courses"][1].id;
  const responses: Record<string, unknown> = {
    "/auth/v1/user": applicant,
    "/rest/v1/account_roles": portal ? [{ role_code: portal.role }] : [],
    "/rest/v1/profiles": portal ? [{ display_name: "Fixture", status: portal.active ? "active" : "disabled" }] : [],
    "/rest/v1/support_requests": [{
      id: examId, title: "طلب مسند للتجربة", details: "متابعة", status: "new", contact_name: "QA",
      contact_email: "staff@example.test", support_replies: [], escalated_manager_id: null,
    }],
    "/rest/v1/support_request_activity": [],
    ...catalog,
    "/rest/v1/teacher_profiles": [{ full_name: "QA Teacher", qualification: "Fixture", portrait_path: null }],
    "/rest/v1/learning_groups": [],
    "/rest/v1/guardian_links": portal?.role === "parent" ? linked : [],
    "/rest/v1/course_enrollments": family.map(({ student_id, profiles }, i) => ({
      student_id, student: profiles, course_id: catalog["/rest/v1/courses"][i].id,
      requester_id: applicant.id, status: "active",
    })),
  };
  if (portal?.role === "parent") {
    if (searchParams.get("role_code") === "eq.student") {
      responses["/rest/v1/account_roles"] = linked.map(({ student_id }) => ({ user_id: student_id }));
    }
    if (searchParams.has("student_id")) {
      const selected = searchParams.get("student_id") === "in.(" + family[1].student_id + ")";
      responses["/rest/v1/group_members"] = selected ? [{ group_id: attemptId }] : [];
      responses["/rest/v1/session_attendance"] = selected ? [{
        student_id: family[1].student_id, profiles: family[1].profiles, session_id: examId, status: "present",
        class_sessions: { title: "Attendance two", starts_at: "2026-12-16T10:00:00Z" },
      }] : [];
      responses["/rest/v1/course_enrollments"] = selected ? [{ course_id: secondCourse }] : [];
      responses["/rest/v1/course_assignment_submissions"] = selected ? [{
        student_id: family[1].student_id, assignment_id: examId, profiles: family[1].profiles,
        response: "Private answer", feedback: "Reviewed learner two",
      }] : [];
    }
    const start = Date.now();
    responses["/rest/v1/class_sessions"] = searchParams.getAll("group_id").includes("in.(" + attemptId + ")") ? [{
      id: examId, title: "Schedule two", status: "scheduled", learning_groups: { name: "Group two" },
      starts_at: new Date(start).toISOString(), ends_at: new Date(start + 3600000).toISOString(),
    }] : [];
    responses["/rest/v1/course_assignments"] = searchParams.get("course_id") === "in.(" + secondCourse + ")"
      ? [{ id: examId, course_id: secondCourse, title: "Assignment two", instructions: "Read", archived_at: null, due_on: null }] : [];
  }
  if (request.method === "GET" && Object.hasOwn(responses, path)) {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(responses[path]));
  } else if (portal?.active && request.method === "POST" && path.startsWith("/rest/v1/rpc/") &&
      path !== "/rest/v1/rpc/is_current_teacher_applicant") {
    const action = path.split("/").at(-1)!;
    rpcCalls.push(action);
    const responses: Record<string, unknown> = {
      exam_available: [{ id: examId, title: fixtureAttempt.title, opens_at: fixtureAttempt.server_time,
        closes_at: fixtureAttempt.deadline, duration_seconds: 1800, can_start: true }],
      exam_attempt_history: [], exam_results: [{ attempt: attemptId, student_name: "QA", score: 1,
        maximum: 2, title: "نتيجة منشورة", passed: true, effective: true, details: [] }],
      exam_author_scopes: [], exam_staff_versions: [], exam_reports: [], exam_bank: [],
      service_escalation_targets: [], finance_learning_access: true,
      finance_catalog: {
        students: portal.role === "parent" ? linked.map(child => ({ id: child.student_id, name: child.profiles.display_name }))
          : [{ id: applicant.id, name: "Student" }],
        offers: [{ id: examId, title: "Monthly plan", course_title: "Math", price_minor: "12000", duration_days: 30 }],
        methods: [{ id: examId, label: "Bank", instructions: "Test only", kind: "bank" }],
      },
      finance_my_orders: [{ id: attemptId, title: "Current order", price_minor: 12000, discount_minor: 1000,
        payable_minor: 11000, payment_state: "none", subscription_state: "pending_payment", ends_at: null }],
      finance_staff_queue: [],
      finance_teacher_statement: [
        { id: examId, course_title: "Math", status: "approved", amount_minor: "12000", payout_minor: null },
        { id: attemptId, course_title: "Art", status: "pending", amount_minor: "1500", payout_minor: null },
      ],
      read_lesson_progress: family.map(({ student_id, profiles }, i) => ({
        student_id, student_name: profiles.display_name, course_title: "Progress " + (i + 1),
        course_id: catalog["/rest/v1/courses"][i].id, total_lessons: 4, completed_lessons: i,
      })),
    };
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      const args = JSON.parse(body || "{}");
      if (action === "finance_teacher_statement" && statementUnavailable) {
        response.writeHead(503, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ message: "Fixture unavailable" }));
        return;
      }
      if (action === "finance_place_order" && portal?.role === "parent" &&
          linked.some(child => child.student_id === args.p_student)) {
        financeOrder = args;
        responses.finance_place_order = attemptId;
      }
      if (action === "exam_begin" && args.p_exam === examId) responses.exam_begin = attemptId;
      if (action === "exam_attempt_view") responses.exam_attempt_view = args.p_attempt === attemptId ? fixtureAttempt : null;
      response.writeHead(Object.hasOwn(responses, action) ? 200 : 404, { "Content-Type": "application/json" });
      response.end(JSON.stringify(responses[action] ?? null));
    });
  } else if (request.method === "POST" && path === "/rest/v1/rpc/is_current_teacher_applicant") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(!portal));
  } else {
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end("{}");
  }
});

test.skip(({ baseURL }) => baseURL !== "http://127.0.0.1:3101", "Requires the dedicated loopback guest preview");

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    fixtures.once("error", reject);
    fixtures.listen(54321, "127.0.0.1", resolve);
  });
});

test.afterAll(async () => {
  if (fixtures.listening) await new Promise<void>((resolve, reject) => {
    fixtures.close((error) => error ? reject(error) : resolve());
  });
});

for (const width of [375, 768, 1440]) {
  test(`guest applicant signup renders without CAPTCHA at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/teachers/apply");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/teachers\/apply$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "انضم كمدرس" })).toBeVisible();
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveJSProperty("required", true);
    await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toBeVisible();
    await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "تسجيل الدخول", exact: true }).last()).toHaveAttribute("href", "/login?next=%2Fteachers%2Fapply");
    await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("confirmed roleless applicants reach the application even when profile RLS hides the row", async ({ page, baseURL }) => {
  await signInFixture(page, baseURL!);
  await page.goto("/teachers/apply");
  await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toBeVisible();
  await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toHaveCount(0);
  await expect(page.locator("main input[name=email]")).toHaveCount(0);
  await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تسجيل الخروج" })).toBeVisible();
});

test("teacher application tracking retains its Turnstile action", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.turnstile = {
        render(container, options) {
          container.dataset.fixtureAction = options.action;
          return "tracking-widget";
        },
        remove() {}
      };`,
    }));
  await page.goto("/teachers/track");
  await expect(page.locator('[data-fixture-action="teacher_track"]')).toHaveCount(1);
  await expect(page.locator('input[name="captchaToken"]')).toHaveValue("");
});

async function signInFixture(page: import("@playwright/test").Page, baseURL: string) {
  expect(baseURL).toBe("http://127.0.0.1:3101");
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: applicant.id, exp: expires, aud: "authenticated" })}.fixture`;
  await page.context().addCookies([{
    name: "sb-127-auth-token",
    value: `base64-${encode({ access_token: token, refresh_token: "fixture", expires_at: expires, user: applicant })}`,
    url: baseURL!, httpOnly: true,
  }]);
}

for (const role of ["admin", "manager", "teacher", "student", "parent", "customer_service", "support"]) {
  test(`isolated portal boundary for ${role} including suspension`, async ({ page, baseURL }) => {
    const own = "/" + role.replace("_", "-");
    const denied = role === "admin" ? "/customer-service" : "/admin";
    portal = { role, active: true };
    try {
      await signInFixture(page, baseURL!);
      await page.goto(own);
      await expect(page).toHaveURL(url => url.pathname === own);
      await expect(page.locator("main")).toBeVisible();
      const navigation = page.getByRole("navigation", { name: /أقسام الإدارة|أقسام لوحة التحكم/ });
      await expect(navigation.first()).toBeVisible();
      if (role === "teacher") await expect(page.getByRole("heading", { name: "QA Teacher" })).toBeVisible();
      await expect(page).toHaveURL(url => url.pathname === own);
      const target = ["parent", "student"].includes(role) ? "/exams"
        : ["admin", "manager", "teacher"].includes(role) ? "/exam-management" : null;
      const examLinks = page.locator('nav a[href="/exams"], nav a[href="/exam-management"]');
      if (target) {
        await expect(examLinks.first()).toHaveAttribute("href", target);
      } else {
        await expect(examLinks).toHaveCount(0);
      }
      for (const width of [375, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await expect(page.locator("main")).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
      await page.goto(denied);
      await expect(page).toHaveURL(url => url.pathname === "/account" ||
        (url.pathname === "/" && url.searchParams.get("message") === "denied"));
      portal.active = false;
      await page.goto(own);
      await expect(page).toHaveURL(url => ["/", "/login"].includes(url.pathname));
      await expect(navigation).toHaveCount(0);
    } finally {
      portal = undefined;
    }
  });
}

test("guest attendance deep links preserve valid session IDs only", async ({ request }) => {
  const path = "/admin/attendance/sessions/11111111-1111-4111-8111-111111111111";
  const result = await request.get(path, { maxRedirects: 0 });
  expect(result.status()).toBe(307);
  const url = new URL(result.headers().location!, result.url());
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("next")).toBe(path);
  const invalid = await request.get("/admin/attendance/sessions/invalid", { maxRedirects: 0 });
  expect(invalid.status()).toBe(307);
  expect(invalid.headers().location).toContain("section-unavailable");
});

test("contact page presents readable Arabic channel instructions", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByText("تواصل مع فريق LiveSchool عبر قنواتنا الرسمية.")).toBeVisible();
});

test.describe("seeded hierarchy", catalogJourneys);

for (const role of ["admin", "manager", "teacher", "parent", "student", "customer_service", "support"]) {
  test("exam navigation and scoped reads for " + role, async ({ page, baseURL }) => {
    portal = { role, active: true };
    rpcCalls.length = 0;
    try {
      await signInFixture(page, baseURL!);
      await page.goto("/exams");
      if (["customer_service", "support"].includes(role)) {
        await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
        expect(rpcCalls.filter(name => name.startsWith("exam_"))).toEqual([]);
      } else if (["teacher", "manager", "admin"].includes(role)) {
        await expect(page).toHaveURL(url => url.pathname === "/exam-management");
        await expect(page.getByRole("heading", { name: "إدارة الاختبارات والتقارير" })).toBeVisible();
        expect(rpcCalls).toContain("exam_reports");
        expect(rpcCalls.includes("exam_author_scopes")).toBe(role !== "manager");
      } else {
        await expect(page.getByText(/نتيجة منشورة/)).toBeVisible();
        expect(rpcCalls).toContain("exam_results");
        expect(rpcCalls.includes("exam_available")).toBe(role === "student");
        expect(rpcCalls.includes("exam_attempt_history")).toBe(role === "student");
      }
      if (role !== "student") {
        await page.goto("/exams/" + attemptId);
        await expect(page.getByText("اختر إجابة واحدة")).toHaveCount(0);
        expect(rpcCalls).not.toContain("exam_attempt_view");
        expect(rpcCalls).not.toContain("exam_begin");
        return;
      }
      await page.getByRole("button", { name: "بدء الاختبار أو استئنافه" }).click();
      await expect(page).toHaveURL(url => url.pathname === "/exams/" + attemptId);
      await expect(page.getByRole("radio", { name: "خيار أول" })).toBeVisible();
      await expect(page.getByRole("link", { name: "العودة إلى الاختبارات والنتائج" })).toHaveAttribute("href", "/exams");
      expect(rpcCalls).toContain("exam_begin");
      expect(rpcCalls).toContain("exam_attempt_view");
      let allowSave = false;
      const writes: string[] = [];
      await page.route("http://127.0.0.1:54321/rest/v1/rpc/exam_*", async route => {
        const request = route.request();
        const name = new URL(request.url()).pathname.split("/").at(-1)!;
        if (name === "exam_attempt_view") return route.fulfill({ json: fixtureAttempt });
        expect(request.postDataJSON().p_attempt).toBe(attemptId);
        writes.push(name);
        if (name === "exam_save_answer") {
          expect(request.postDataJSON().p_response).toEqual([0]);
          return route.fulfill({ json: allowSave });
        }
        return route.fulfill({ json: "2026-12-16T10:02:00Z" });
      });
      await page.getByRole("radio", { name: "خيار أول" }).check();
      const submit = page.getByRole("button", { name: "تسليم نهائي" });
      await submit.click();
      await expect(page.getByText(/تعذّر حفظ بعض الإجابات/)).toBeVisible();
      await expect(submit).toBeEnabled();
      expect(writes).toContain("exam_save_answer");
      expect(writes).not.toContain("exam_submit");
      allowSave = true;
      await submit.click();
      await expect(page.getByText("تم تسليم الاختبار.")).toBeVisible();
      expect(writes.at(-1)).toBe("exam_submit");
      expect(writes.filter(name => name === "exam_submit")).toHaveLength(1);
      await page.goto("/exams/" + examId);
      await expect(page.getByText("اختر إجابة واحدة")).toHaveCount(0);
    } finally {
      portal = undefined;
    }
  });
}

test("service pages deny a student before reading the queue, then allow assigned service work", async ({ page, baseURL }) => {
  const pages = ["/customer-service", "/customer-service/requests", "/customer-service/activity", "/customer-service/remedial-classes"];
  portal = { role: "student", active: true };
  rpcCalls.length = 0;
  try {
    await signInFixture(page, baseURL!);
    for (const path of pages) {
      await page.goto(path);
      await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
    }
    expect(rpcCalls).not.toContain("service_escalation_targets");
    portal.role = "customer_service";
    await page.goto(pages[1]);
    await expect(page.getByText("طلب مسند للتجربة").first()).toBeVisible();
    expect(rpcCalls).toContain("service_escalation_targets");
    await page.goto(pages[2]);
    await expect(page.getByRole("heading", { name: "سجل النشاط" })).toBeVisible();
    portal.active = false;
    await page.goto(pages[1]);
    await expect(page.getByText("طلب مسند للتجربة")).toHaveCount(0);
    await expect(page).toHaveURL(url => ["/", "/login", "/account"].includes(url.pathname));
  } finally {
    portal = undefined;
  }
});

test("parent bookmarks select only linked learners and stop showing data after unlink", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  const id = family[1].student_id;
  const bookmark = "/parent/courses/" + id;
  try {
    await signInFixture(page, baseURL!);
    await page.goto(bookmark);
    await expect(page).toHaveURL("/parent/courses?student=" + id);
    const cards = page.locator("main li");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Learner 2");
    await expect(page.getByRole("link", { name: "واجبات الطالب" })).toHaveAttribute("href", "/parent/assignments?student=" + id);
    await page.getByRole("link", { name: "تقدّم الطالب" }).click();
    await expect(page).toHaveURL("/parent/progress?student=" + id);
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Progress 2");
    linked = family.slice(0, 1);
    await page.reload();
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    await page.goto(bookmark);
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    portal.role = "student";
    await page.goto(bookmark);
    await expect(page).toHaveURL(url => url.pathname === "/account");
    await page.goto("/student/courses");
    await expect(page.getByText("لا توجد مقررات مسجلة")).toBeVisible();
    await expect(cards).toHaveCount(0);
  } finally {
    linked = family;
    portal = undefined;
  }
});

test("parent assignment feedback stays scoped to the selected active learner", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  const id = family[1].student_id;
  try {
    await signInFixture(page, baseURL!);
    await page.goto("/parent/courses?student=" + id);
    await page.getByRole("link", { name: "واجبات الطالب" }).click();
    await expect(page).toHaveURL("/parent/assignments?student=" + id);
    await expect(page.getByText("Assignment two")).toBeVisible();
    await expect(page.getByText("Reviewed learner two")).toBeVisible();
    await expect(page.getByText("Private answer")).toHaveCount(0);
    linked = family.slice(0, 1);
    await page.reload();
    await expect(page.getByText("لسه مفيش واجبات متاحة.")).toBeVisible();
    await expect(page.getByText("Reviewed learner two")).toHaveCount(0);
  } finally {
    linked = family;
    portal = undefined;
  }
});

for (const [section, label, title] of [
  ["attendance", "حضور الطالب", "Attendance two"],
  ["schedule", "جدول الطالب", "Schedule two"],
]) {
  test("parent " + section + " retains the chosen learner and rejects stale or duplicate selections", async ({ page, baseURL }) => {
    portal = { role: "parent", active: true };
    const id = family[1].student_id;
    const path = "/parent/" + section + "?student=" + id;
    try {
      await signInFixture(page, baseURL!);
      await page.goto("/parent/progress?student=" + id);
      await page.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(path);
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.locator('a[href="/parent/' + section + '"]').filter({ hasText: "كل الأبناء" })).toBeVisible();
      const unavailable = page.getByText("الطالب المحدد غير متاح لهذا الحساب.");
      await page.goto(path + "&student=" + family[0].student_id);
      await expect(unavailable).toBeVisible();
      linked = family.slice(0, 1);
      await page.goto(path);
      await expect(unavailable).toBeVisible();
      await expect(page.getByText(title)).toHaveCount(0);
    } finally {
      linked = family;
      portal = undefined;
    }
  });
}

test("the student account link switches from the public header to portal navigation", async ({ page, baseURL }) => {
  portal = { role: "student", active: true };
  try {
    await signInFixture(page, baseURL!);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/stages/primary");
    const header = page.locator("[data-home-header]");
    const dashboard = header.getByRole("link", { name: "لوحة التحكم", exact: true });
    await expect(dashboard).toHaveAttribute("href", "/student");
    await dashboard.click();
    await expect(page).toHaveURL("/student");
    await expect(header).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "أقسام لوحة التحكم" })).toBeVisible();
  } finally {
    portal = undefined;
  }
});

for (const role of ["admin", "manager", "teacher", "parent", "student", "customer_service", "support"]) {
  test("finance navigation and scoped data for " + role, async ({ page, baseURL }) => {
    portal = { role, active: true };
    rpcCalls.length = 0;
    try {
      await signInFixture(page, baseURL!);
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/finance");
      const financeCalls = () => [...new Set(rpcCalls.filter(name => name.startsWith("finance_")))].sort();
      const tabs = page.getByRole("navigation", { name: "أقسام التبويب" });
      if (role === "support") {
        await expect(tabs).toHaveCount(0);
        expect(financeCalls()).toEqual([]);
        return;
      }
      await expect(tabs).toBeVisible();
      await expect(tabs.getByText("عمليات مباشرة")).toHaveCount(role === "admin" ? 1 : 0);
      await expect(tabs.getByText("تقارير مالية")).toHaveCount(["admin", "manager"].includes(role) ? 1 : 0);
      if (role === "teacher") {
        expect(financeCalls()).toEqual(["finance_teacher_statement"]);
        await expect(page.getByText("135.00 EGP")).toBeVisible();
        statementUnavailable = true;
        await page.reload();
        await expect(page.getByText(/تعذّر تحميل بعض البيانات المالية/)).toBeVisible();
        await expect(page.getByText("0.00 EGP", { exact: true })).toHaveCount(0);
      } else if (role === "parent" || role === "student") {
        expect(financeCalls()).toEqual(["finance_catalog", "finance_my_orders"]);
        if (role === "student") {
          await expect(page).toHaveURL("/account#payments");
          await expect(page.locator("#payments")).toBeVisible();
        } else {
          await tabs.getByText("طلبات اشتراكات").click();
          await expect(page.locator('[name="p_student"]')).toHaveValue("");
        }
        await expect(page.getByText(/مستحق 110.00 EGP/)).toBeVisible();
      } else {
        expect(financeCalls()).toEqual(["finance_staff_queue"]);
        await tabs.getByText("طلبات دفع").click();
        await expect(page.getByText("لا توجد طلبات في الانتظار.")).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    } finally {
      portal = undefined;
      statementUnavailable = false;
    }
  });
}

test("a parent must choose the beneficiary before submitting an order", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  financeOrder = undefined;
  try {
    await signInFixture(page, baseURL!);
    await page.goto("/finance?tab=orders");
    const submit = page.getByRole("button", { name: "تسجيل طلب" });
    await submit.click();
    expect(financeOrder).toBeUndefined();
    await page.getByRole("combobox", { name: "الطالب المستفيد" }).selectOption(family[1].student_id);
    await page.getByLabel("كود الخصم (اختياري)").fill(" SAVE ");
    await submit.click();
    await expect(page.getByText(/تمت معالجة العملية/)).toBeVisible();
    expect(financeOrder).toMatchObject({ p_student: family[1].student_id, p_code: "SAVE", p_renewal: null, p_offer: examId });
  } finally {
    portal = undefined;
    financeOrder = undefined;
  }
});

test("student payments never submit a stale receipt and reuse the same request on retry", async ({ page, baseURL }) => {
  portal = { role: "student", active: true };
  const claims: Record<string, string>[] = [];
  let stored = "old";
  try {
    await signInFixture(page, baseURL!);
    await page.route("http://127.0.0.1:54321/storage/v1/**", route =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 409, json: { message: "Duplicate" } })
        : route.fulfill({ body: stored, contentType: "application/pdf" }));
    await page.route("http://127.0.0.1:54321/rest/v1/rpc/finance_submit_payment", route => {
      claims.push(route.request().postDataJSON());
      return claims.length === 1 ? route.fulfill({ status: 400, json: { message: "Retry" } })
        : route.fulfill({ json: examId });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/student");
    await page.getByRole("link", { name: "المدفوعات", exact: true }).click();
    await expect(page).toHaveURL("/account?portal=student#payments");
    await page.getByLabel("وسيلة الدفع").selectOption(examId);
    await page.locator('[name="reference"]').fill("demo 123");
    await page.locator('[name="receipt"]').setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: Buffer.from("new") });
    const submit = page.getByRole("button", { name: "إرسال للمراجعة" });
    await submit.click();
    await expect(page.getByText(/يوجد إيصال مختلف/)).toBeVisible();
    expect(claims).toHaveLength(0);
    stored = "new";
    await submit.click();
    await expect(page.getByText(/تعذّر تسجيل الطلب/)).toBeVisible();
    await submit.click();
    await expect(page.getByText("تم تسجيل الطلب للمراجعة.")).toBeVisible();
    expect(claims).toHaveLength(2);
    expect(claims[1]).toEqual(claims[0]);
    expect(claims[1].p_reference).toBe("DEMO123");
  } finally {
    portal = undefined;
  }
});
