import http from "node:http";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const site = "http://127.0.0.1:31375",
  db = "http://127.0.0.1:31376";
Object.assign(process.env, {
  NODE_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: db,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake",
  SUPABASE_SECRET_KEY: "fake",
  LIVESCHOOL_WEB_ORIGIN: site,
  SITE_LOCK_STORE_DIR: process.cwd() + "/.next/qa-intro-locks",
});
const teacher = crypto.randomUUID(),
  actor = crypto.randomUUID(),
  id = crypto.randomUUID(),
  now = new Date().toISOString();
const profile = {
  user_id: teacher,
  full_name: "سلمى إبراهيم",
  qualification: "بكالوريوس العلوم والتربية",
  subject: "الرياضيات",
  experience_years: 8,
  bio: "أساعد طلاب المرحلة الإعدادية على فهم الرياضيات بتطبيقات من الحياة اليومية، والتدرّب على حل المسائل خطوة بخطوة.",
  portrait_path: null,
  method: "نتدرّب على أمثلة متنوعة ثم نراجع الحلول معًا.",
  grades: ["الأول الإعدادي"],
  stages: ["الإعدادية"],
  specialties: ["الهندسة"],
  courses: [
    {
      id,
      title: "أساسيات الجبر",
      subject: "الرياضيات",
      stage: "الإعدادية",
      grade: "الأول الإعدادي",
      description: "المعادلات والمتغيرات والتطبيقات",
      track: "arabic",
    },
  ],
  services: [{ id, title: "مراجعة الهندسة", grade: "الأول الإعدادي", subject: "الرياضيات" }],
  video: null,
};
const config = {
  enabled: true,
  uploads: true,
  external: true,
  max_mb: 100,
  max_seconds: 180,
  formats: ["mp4", "webm"],
  providers: ["youtube", "vimeo"],
  retention_days: null,
};
const large = process.env.INTRO_LARGE_MP4;
const item = {
  teacher,
  id,
  name: profile.full_name,
  subject: profile.subject,
  source: "upload",
  media: large ? "mp4" : "webm",
  state: "submitted",
  submitted: now,
  created: now,
  verified: now,
  bytes: 12000,
  duration: 2,
  history: [{ at: now, event: "submitted" }],
};
let calls = 0;
let role = "teacher",
  draft = false,
  attested = false,
  sent = false;
let submissions = 0;
let captured = Buffer.alloc(0);
const mock = http.createServer(async (req, res) => {
  const url = new URL(req.url, db),
    key = url.pathname.split("/").pop();
  let data = [];
  if (key === "intro_draft") {
    draft = true;
    data = id;
  }
  if (key === "intro_transition") {
    let body = "";
    for await (const part of req) body += part;
    const { p_next } = JSON.parse(body);
    if (p_next === "submitted") {
      assert.ok(attested);
      submissions++;
      sent = true;
    }
    if (role === "admin") item.state = p_next;
    data = null;
  }
  if (key === "intro_attest") {
    attested = true;
    data = null;
  }
  if (url.pathname.includes("/object/sign/teacher-intros/"))
    data = { signedURL: "/object/sign/sample.webm?token=mock" };
  if (key === "sample.webm") {
    if (!captured.length) {
      res.writeHead(404);
      return res.end();
    }
    const pos = Number(req.headers.range?.match(/bytes=(\d+)/)?.[1] ?? 0);
    res.writeHead(req.headers.range ? 206 : 200, {
      "Content-Type": large ? "video/mp4" : "video/webm",
      "accept-ranges": "bytes",
      "content-length": String(captured.length - pos),
      "Content-Range": "bytes " + pos + "-" + (captured.length - 1) + "/" + captured.length,
    });
    return res.end(captured.subarray(pos));
  }
  if (key === "intro_config") data = config;
  if (key === "admin_student_requests") {
    let body = "";
    for await (const part of req) body += part;
    const { p_view: section, p_state: state } = JSON.parse(body);
    const row = {
      id,
      section: section === "lookup" ? "changes" : section,
      person: "طالب تجريبي",
      created: now,
      decision: state === "approved" ? true : state === "rejected" ? false : null,
      guardian: actor,
      guardian_name: "ولي أمر تجريبي",
      removing: false,
      new_student: section === "registrations",
      contact: "example@example.invalid",
      relation: "أب",
      prior_name: "الاسم السابق",
      new_name: "الاسم الجديد",
      grade: "الأول",
      body: "طلب تجريبي",
    };
    data = { counts: { registrations: 1, changes: 1, guardians: 1, closures: 1 }, total: 1, rows: [row] };
  }
  if (key === "admin_people_rows") {
    let body = "";
    for await (const part of req) body += part;
    const tab = body ? JSON.parse(body).p_tab : url.searchParams.get("p_tab");
    if (tab === "student")
      data = [
        {
          id: teacher,
          name: "طالب تجريبي",
          phone: "٠١٠١٢٣٤٥٦٧٨",
          roles: "student",
          state: "active",
          registered: now,
        },
      ];
  }
  if (key === "intro_rows") {
    const record =
      role === "admin"
        ? item
        : { ...item, state: sent ? "submitted" : "draft", teacher: actor, verified: attested ? now : null };
    data = req.headers.accept?.includes("vnd.pgrst.object") ? record : draft || role === "admin" ? [record] : [];
    res.setHeader("content-range", "*/" + data.length);
  }
  if (key === "teacher_profiles") data = profile;
  if (key === "public_teacher_card") data = profile;
  if (key === "user")
    data = {
      id: actor,
      email_confirmed_at: now,
      app_metadata: {},
      email: "qa@example.invalid",
      user_metadata: {},
    };
  if (key === "profiles") data = [{ status: "active", user_id: actor, display_name: profile.full_name }];
  if (key === "account_roles") data = [{ role_code: role }];
  if (key === "finance_report_scopes") data = { people: [], courses: [], grants: [] };
  if (Array.isArray(data) && req.headers.prefer?.includes("count=exact"))
    res.setHeader("content-range", "*/" + data.length);
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(data));
});
mock.listen(31376, "127.0.0.1");
const app = (await import("next")).default({ dev: false, hostname: "127.0.0.1", port: 31375 });
await app.prepare();
const server = http.createServer(app.getRequestHandler());
server.listen(31375, "127.0.0.1");
const browser = await chromium.launch();
let status = 1;
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => (r.request().url().startsWith(site) ? r.continue() : r.abort()));
  page.setDefaultTimeout(18000);
  page.setDefaultNavigationTimeout(45000);
  await page.addInitScript({
    path: (await import("node:module")).createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  });
  const visit = async () => {
    await page.goto(site + "/teachers/" + teacher, { waitUntil: "load" });
    await page.getByRole("heading", { name: profile.full_name }).first().waitFor();
  };
  const shots = async (name) => {
    for (const width of [375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 930 });
      await page.waitForTimeout(170);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + width);
      await page.screenshot({
        path: "test-results/intro-qa/" + name + "-" + width + ".jpg",
        fullPage: true,
        quality: 78,
      });
    }
  };
  await visit();
  await shots("without-video");
  assert.equal(await page.locator("iframe,video").count(), 0);
  assert.ok((await page.title()).includes(profile.full_name));
  assert.equal(
    await page.locator("link[rel=canonical]").getAttribute("href"),
    "https://liveschool.awexen.com/teachers/" + teacher,
  );
  assert.ok(await page.locator('a[href="/courses/' + id + '"]').count());
  assert.ok(await page.locator('a[href*="/student/remedial-classes?class="]').count());
  const buffer = Buffer.from(
    await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d"),
        stream = canvas.captureStream(20),
        data = [];
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
      const ready = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.ondataavailable = (e) => data.push(e.data);
      recorder.start();
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = "#17594e";
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = "white";
        ctx.fillRect(i * 8, 60, 40, 40);
        await new Promise((resolve) => setTimeout(resolve, 65));
      }
      recorder.stop();
      await ready;
      return [...new Uint8Array(await new Blob(data).arrayBuffer())];
    }),
  );
  const { BufferSource } = await import("mediabunny");
  const { inspectMedia } = await import("../src/features/teachers/introduction/media.ts");
  const facts = await inspectMedia(new BufferSource(buffer), "webm", 100, 180);
  assert.ok(facts.duration > 1);
  await assert.rejects(inspectMedia(new BufferSource(buffer), "mp4", 100, 180));
  await assert.rejects(inspectMedia(new BufferSource(buffer), "webm", 100, 1));
  let fail = false;
  await page.route(site + "/api/teacher-intro/**", (route) => {
    calls++;
    return fail
      ? route.fulfill({ status: 404 })
      : route.fulfill({ json: { url: site + "/demo.webm", upload: true } });
  });
  await page.route(site + "/demo.webm", (route) => route.fulfill({ body: buffer, contentType: "video/webm" }));
  profile.video = id;
  await visit();
  await shots("after");
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run(document.querySelector("article"), {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      })
    ).violations.map((v) => v.id),
  );
  assert.deepEqual(violations, []);
  assert.equal(calls, 0);
  const play = page.getByRole("button", { name: "تشغيل الفيديو التعريفي" });
  await page.setViewportSize({ width: 375, height: 880 });
  await play.click();
  const video = page.locator("video");
  await video.waitFor();
  assert.ok(await video.evaluate((e) => !e.autoplay && e.controls && e.paused));
  await video.evaluate((e) => e.play());
  await page.waitForFunction(() => document.querySelector("video").currentTime > 0);
  console.log("video inspected, played on mobile", facts);
  fail = true;
  await visit();
  await play.click();
  await page.getByText("الفيديو غير متاح حاليًا", { exact: false }).first().waitFor();
  fail = false;
  await page.context().addCookies([
    {
      name: "sb-127-auth-token",
      value:
        "base64-" +
        Buffer.from(
          JSON.stringify({
            access_token: "fake",
            refresh_token: "fake",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: {
              id: actor,
              email_confirmed_at: now,
              app_metadata: {},
              user_metadata: {},
              aud: "authenticated",
            },
          }),
        ).toString("base64url"),
      url: site,
    },
  ]);
  const auth = (await page.context().cookies(site)).find((c) => c.name === "sb-127-auth-token");
  await page.context().addCookies([{ name: "sb-ttldhvtrhsaiqxddcdwa-auth-token", value: auth.value, url: site }]);
  await page.goto(site + "/account?portal=teacher", { waitUntil: "load" });
  await page.locator("#intro-video").waitFor();
  await page.locator("#intro-video").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/intro-qa/teacher.jpg", quality: 80 });
  await page.getByLabel("إضافة رابط فيديو خارجي").check();
  await page.locator("#intro-video input[type=url]").fill("javascript:alert(1)");
  await page.locator("#intro-video [role=alert]").waitFor();
  await page.locator("#intro-video input[type=url]").fill("https://youtu.be/abcdefghijk");
  await page.getByRole("button", { name: "حفظ المسودة" }).waitFor();
  await page.getByLabel("رفع فيديو من الجهاز").check();
  if (large) {
    await page.locator("#intro-video input[type=file]").setInputFiles(large);
  } else
    await page
      .locator("#intro-video input[type=file]")
      .setInputFiles({ name: "demo.webm", mimeType: "video/webm", buffer });
  await page.locator("#intro-video video").waitFor();
  const fallback = process.env.INTRO_FALLBACK === "1";
  let fallbackCount = 0;
  await page.route("**/storage/v1/object/teacher-intros/**", async (route) => {
    const request = route.request();
    assert.equal(request.method(), "POST");
    assert.equal(request.headers()["x-upsert"], "false");
    assert.ok(request.url().endsWith("/" + actor + "/" + id + "." + item.media));
    fallbackCount++;
    captured = request.postDataBuffer();
    uploaded = captured.length;
    return route.fulfill({ status: 200, headers: { "access-control-allow-origin": site }, json: {} });
  });
  let uploaded = 0,
    attempts = 0;
  await page.route("**/storage/v1/upload/resumable**", async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": site,
      "access-control-expose-headers": "Location,Upload-Offset,Tus-Resumable",
      "tus-resumable": "1.0.0",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          ...headers,
          "access-control-allow-methods": "POST,HEAD,PATCH",
          "access-control-allow-headers": request.headers()["access-control-request-headers"] || "*",
        },
      });
    if (!attempts++) return route.fulfill({ status: 413, headers });
    if (fallback) return route.fulfill({ status: 405, headers });
    if (attempts === 2) return route.fulfill({ status: 503, headers });
    captured = Buffer.concat([captured, request.postDataBuffer() ?? Buffer.alloc(0)]);
    uploaded = captured.length;
    return route.fulfill({
      status: request.method() === "POST" ? 201 : 204,
      headers: { ...headers, location: request.url() + "/synthetic", "upload-offset": String(uploaded) },
    });
  });
  await page.getByRole("button", { name: large ? "ضغط ورفع الفيديو" : "رفع الفيديو", exact: true }).click();
  await page
    .getByText("حجم الفيديو أكبر من حد التخزين.", { exact: false })
    .waitFor({ timeout: large ? 180000 : 12000 })
    .catch(async (error) => {
      console.log(await page.locator("#intro-video [role=status]").textContent());
      throw error;
    });
  assert.equal(fallbackCount, 0);
  assert.equal(submissions, 0);
  assert.equal(await page.getByRole("button", { name: "إرسال للمراجعة", exact: true }).count(), 0);
  await page.getByRole("button", { name: "استئناف الرفع" }).click();
  await page
    .waitForFunction(
      () => document.querySelector("#intro-video [role=status]")?.textContent?.includes("اكتمل التحقق"),
      null,
      { timeout: 12000 },
    )
    .catch(async () =>
      console.log("upload status", await page.locator("#intro-video [role=status]").textContent()),
    );
  assert.equal(fallbackCount, Number(fallback));
  console.log(
    fallback ? "Fallback bytes" : "TUS bytes",
    uploaded,
    large ? "MP4" : buffer.length,
    "attested",
    attested,
  );
  if (large) {
    const { Input, MP4 } = await import("mediabunny");
    const source = new Input({ source: new BufferSource(captured), formats: [MP4] });
    try {
      const audio = await source.getPrimaryAudioTrack();
      assert.ok(audio);
      const duration = await source.computeDuration();
      const original = (await (await import("node:fs/promises")).stat(large)).size;
      console.log("compressed MP4", original, captured.length, duration, await audio.getCodec());
      assert.ok(original > 50 * 1048576 && captured.length < 50 * 1048576 && Math.abs(duration - 57) < 1);
    } finally {
      source.dispose();
    }
  } else assert.deepEqual(captured, buffer);
  assert.ok(attempts >= 2);
  assert.ok(attested);
  assert.equal(await page.getByRole("button", { name: "إرسال للمراجعة", exact: true }).count(), 0);
  await page.getByText("طلبك قيد المراجعة.", { exact: false }).first().waitFor();
  assert.ok(sent);
  assert.equal(submissions, 1);
  role = "admin";
  await page.goto(site + "/admin/settings", { waitUntil: "load" });
  await page.getByText("إعدادات الفيديوهات التعريفية").waitFor();
  await shots("settings");
  await page.goto(site + "/admin", { waitUntil: "load" });
  const pending = page.locator('[aria-labelledby="pending-title"]');
  assert.equal(await page.locator('a[href="/admin/people?tab=requests"]').count(), 0);
  await pending.locator('a[href="/admin/people?tab=teacher&view=reviews#videos"]').click();
  await page.waitForURL("**/admin/people?tab=teacher&view=reviews#videos");
  await page.locator("#videos").waitFor();
  await page.goto(site + "/admin/people?tab=requests");
  await page.waitForURL("**/admin#pending-title");
  await page.goto(site + "/admin/approvals?intro.state=submitted", { waitUntil: "load" });
  await page.waitForURL("**/admin/people?tab=teacher&view=reviews&intro.state=submitted#videos");
  await page.getByRole("heading", { name: "إدارة المستخدمين" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "الطلبات", exact: true }).count(), 0);
  assert.equal(await page.locator("#videos").count(), 1);
  await page.locator('aside a[href="/admin/people?tab=teacher"]').first().click();
  const teacherNav = page.locator('aside [role="group"][aria-label="المدرسون"]');
  assert.equal(await teacherNav.getByRole("link", { name: "الفيديوهات التعريفية" }).count(), 0);
  await teacherNav.getByRole("link", { name: "تعديلات الملف والتخصصات" }).click();
  await page.waitForURL("**/admin/people?tab=teacher&view=reviews");
  await page.locator("#videos").waitFor();
  assert.equal(await page.locator("main [role=alert]").count(), 0);
  await shots("teacher-reviews");
  await page.getByRole("button", { name: "تصفية بالتاريخ" }).click();
  await page.waitForURL(/people\?tab=teacher&view=reviews&intro\.day=#videos/);
  await page.locator("#videos").scrollIntoViewIfNeeded();
  await page.locator("#videos button").filter({ hasText: "عرض التفاصيل" }).click();
  await page.getByRole("button", { name: "بدء المراجعة" }).waitFor();
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 880 });
    await page.waitForTimeout(250);
    assert.ok(
      await page
        .getByRole("dialog")
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1 && d.offsetHeight <= innerHeight),
    );
    await page.screenshot({ path: "test-results/intro-qa/review-" + width + ".jpg", quality: 80 });
  }
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.locator("#videos input[type=search]").fill("سلمى");
  await page.waitForURL((u) => u.searchParams.get("intro.q") === "سلمى");
  await page.locator("#videos button").filter({ hasText: "عرض التفاصيل" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "بدء المراجعة" }).click();
  await page.getByRole("button", { name: "رفض", exact: true }).click();
  await page.getByText("اكتب سبب القرار أولًا.").waitFor();
  await page.getByRole("button", { name: "اعتماد ونشر" }).click();
  await page.getByRole("button", { name: "إيقاف النشر" }).waitFor();
  assert.equal(item.state, "published");
  await page.goto(site + "/admin/people?tab=student", { waitUntil: "load" });
  const nav = page.locator('aside [role="group"][aria-label="الطلاب"]');
  await nav.waitFor();
  assert.equal(await nav.getByRole("link").count(), 5);
  const showDetails = page.locator("main").getByRole("button", { name: "عرض التفاصيل", exact: true });
  const wa = 'a[href="https://wa.me/201012345678"]';
  const phone = page.locator("main table").locator(wa);
  await phone.waitFor();
  assert.equal(await phone.innerText(), "٠١٠١٢٣٤٥٦٧٨");
  assert.equal(await phone.getAttribute("target"), "_blank");
  assert.match(await phone.getAttribute("rel"), /noreferrer/);
  await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "intercepted" }));
  const [chat] = await Promise.all([page.waitForEvent("popup"), phone.click()]);
  assert.equal(chat.url(), "https://wa.me/201012345678");
  await chat.close();
  await showDetails.first().click();
  await page.getByRole("dialog").locator(wa).waitFor();
  console.log("WhatsApp directory and dialog passed");
  await page.getByText("تعديل اسم العرض", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  for (const [view, label] of [
    ["registrations", "السماح بتسجيل الطالب دون ربط"],
    ["changes", "قبل التعديل"],
    ["guardians", "صلاحيات ولي الأمر عند الاعتماد"],
    ["closures", "اعتماد بعد التحقق"],
  ]) {
    await nav.locator('a[href$="view=' + view + '"]').click();
    await page.waitForURL("**/admin/people?tab=student&view=" + view);
    assert.equal(await page.locator("main [role=alert]").count(), 0);
    await page.getByLabel("كل الحالات", { exact: true }).selectOption("pending");
    await page.waitForURL("**&state=pending");
    await showDetails.first().click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    assert.ok((await dialog.textContent()).includes(label), view);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(160);
      assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), view);
      await page.screenshot({ path: "test-results/intro-qa/student-" + view + "-" + width + ".jpg" });
    }
    await page.keyboard.press("Escape");
    await page.getByLabel("كل الحالات", { exact: true }).selectOption("rejected");
    await page.waitForURL("**&state=rejected");
    await showDetails.first().click();
    await dialog.waitFor();
    assert.equal(await dialog.locator("form").count(), 0);
    await page.keyboard.press("Escape");
    console.log("student queue passed", view);
  }
  await page.goto(site + "/admin/people?tab=student&view=lookup&q=" + id);
  await page.waitForURL("**/admin/people?tab=student&view=changes&q=" + id);
  await page.getByRole("dialog").getByText("قبل التعديل").waitFor();
  console.log("public, teacher and admin passed");
  status = 0;
} catch (error) {
  console.error(error.stack);
} finally {
  await browser.close();
  server.close();
  mock.close();
  await app.close();
}
process.exit(status);
