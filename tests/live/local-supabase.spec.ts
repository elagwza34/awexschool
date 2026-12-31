import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readSupabaseEnvironment } from "../../src/config/environment";
import { adminNavigationDomains } from "../../src/features/auth/dashboard-roles";
import { verifyQaStack } from "../../scripts/verify-qa-stack.mjs";

let localEnvironment: ReturnType<typeof readSupabaseEnvironment> = null;
let skipReason = "BLOCKED: set LIVESCHOOL_LIVE_TESTS=1 with explicitly allowlisted local-only Supabase keys.";

if (process.env.LIVESCHOOL_LIVE_TESTS === "1") {
  try {
    localEnvironment = readSupabaseEnvironment();
  } catch (error) {
    skipReason = `BLOCKED: ${error instanceof Error ? error.message : "unsafe local test environment"}`;
  }
}

const enabled = Boolean(localEnvironment?.key && localEnvironment.secretKey);
test.skip(!enabled, skipReason);
test.beforeAll(async () => {
  if (!localEnvironment) throw Error("Disposable QA environment required");
  await verifyQaStack(localEnvironment);
});

function localAdmin() {
  if (!localEnvironment?.secretKey) throw new Error("Local Supabase credentials are unavailable.");
  return createClient(localEnvironment.url, localEnvironment.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function login(page: Page, email: string, password: string, destination: string) {
  await page.goto("/login?next=" + encodeURIComponent(destination));
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(new RegExp(`${destination}(?:[?#]|$)`));
}

for (const kind of ["student", "parent", "teacher_applicant"] as const) {
  test(`local ${kind} signup persists metadata and the triggered account role`, async ({ page }) => {
    const admin = localAdmin();
    const email = `phase-01-${kind}-${randomUUID()}@example.test`;
    const password = `Local-test-${randomUUID()}`;
    let userId: string | undefined;
    try {
      const applicant = kind === "teacher_applicant";
      await page.goto(applicant ? "/teachers/apply" : "/register");
      await page.getByLabel("الاسم الكامل").fill("Local QA Learner");
      await page.getByLabel("البريد الإلكتروني").fill(email);
      if (!applicant) {
        await page.locator('input[name="phone"]').fill("2025550146");
        await page.getByLabel("نوع الحساب").selectOption(kind);
      }
      await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
      await page.getByLabel("تأكيد كلمة المرور").fill(password);
      await page.getByRole("button", { name: applicant ? "إنشاء حساب متقدم وتأكيد البريد" : "تسجيل جديد" }).click();
      await expect(page).toHaveURL(/\/register\?message=confirm$/);

      const { data: users, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      expect(error).toBeNull();
      const user = users.users.find(({ email: candidate }) => candidate?.toLowerCase() === email);
      expect(user).toBeDefined();
      userId = user!.id;
      expect(user!.user_metadata).toMatchObject({ display_name: "Local QA Learner", account_kind: kind });
      expect(user!.email_confirmed_at).toBeFalsy();
      let code = "";
      await expect.poll(async () => {
        const mail = "http://127.0.0.1:54324/api/v1";
        const response = await fetch(mail + "/search?query=" + encodeURIComponent("to:" + email), { redirect: "error" });
        if (!response.ok) throw new Error("Local Mailpit search unavailable");
        const result: { messages: { ID: string, To: { Address: string }[] }[] } = await response.json();
        const hit = result.messages.find(m => m.To.some(t => t.Address === email));
        if (!hit) return false;
        const body = await fetch(mail + "/message/" + encodeURIComponent(hit.ID), { redirect: "error" });
        const { HTML } = await body.json();
        code = HTML.match(/<bdi[^>]*>([0-9]{6,10})<\/bdi>/)?.[1] ?? "";
        return Boolean(code);
      }, { timeout: 15000 }).toBe(true);
      await page.getByLabel("كود التفعيل").fill(code);
      await page.getByRole("button", { name: applicant ? "تأكيد" : "تفعيل الحساب", exact: true }).click();
      await expect(page).toHaveURL(url => url.pathname !== "/register" && url.pathname !== "/login");
      expect((await admin.auth.admin.getUserById(userId)).data.user?.email_confirmed_at).toBeTruthy();
      const roles = await admin.from("account_roles").select("role_code").eq("user_id", userId);
      expect(roles.error).toBeNull();
      expect(roles.data).not.toBeNull();
      expect(roles.data!.map(({ role_code }) => role_code)).toEqual(applicant ? [] : [kind]);
      if (applicant) {
        await expect(page).toHaveURL(/\/account\?from=login$/);
        await expect(page.getByRole("heading", { name: "لوحة المدرّس المتقدّم" })).toBeVisible();
        await expect(page.getByRole("link", { name: /استكمال طلب التدريس/ })).toHaveAttribute("href", "/teachers/apply");
        await page.goto("/teacher");
        await expect(page).toHaveURL(/\/account$/);
        await expect(page.getByRole("heading", { name: "لوحة المدرّس المتقدّم" })).toBeVisible();
      }
    } finally {
      if (userId) await admin.auth.admin.deleteUser(userId);
    }
  });
}

test("local role gates protect administration and inbox attachment controls", async ({ page, browser, baseURL }) => {
  const admin = localAdmin();
  const studentPassword = `Local-test-${randomUUID()}`;
  const adminPassword = `Local-test-${randomUUID()}`;
  const student = await admin.auth.admin.createUser({
    email: `phase-01-student-${randomUUID()}@example.test`, password: studentPassword,
    email_confirm: true, user_metadata: { display_name: "Local QA Student", account_kind: "student" },
  });
  expect(student.error).toBeNull();
  const studentId = student.data.user!.id;
  let adminId: string | undefined;
  try {
    const administrator = await admin.auth.admin.createUser({
      email: `phase-01-admin-${randomUUID()}@example.test`, password: adminPassword,
      email_confirm: true, user_metadata: { display_name: "Local QA Admin", account_kind: "student" },
    });
    expect(administrator.error).toBeNull();
    adminId = administrator.data.user!.id;
    const assigned = await admin.rpc("assign_created_account_role", { account_id: adminId, assigned_role: "admin" });
    expect(assigned.error).toBeNull();
    expect(assigned.data).toBe(true);

    await login(page, student.data.user!.email!, studentPassword, "/student");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/\?message=denied$/);

    await page.goto("/admin/settings");
    await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
    const writes: string[] = [];
    page.on("request", (request) => {
      if (/\/storage\/v1\/object\/upload|\/rpc\/(send_direct_chat|send_message)/.test(request.url())) writes.push(request.url());
    });
    await page.goto("/student/chat");
    await expect(page).toHaveURL(/\/messages$/);
    await expect(page.getByRole("heading", { name: "المحادثات", exact: true })).toBeVisible();
    await expect(page.locator("textarea")).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
    expect(writes).toEqual([]);

    const adminContext = await browser.newContext({ baseURL });
    try {
      const adminPage = await adminContext.newPage();
      await login(adminPage, administrator!.data.user!.email!, adminPassword, "/admin");
      await adminPage.goto("/admin");
      await expect(adminPage).toHaveURL(/\/admin$/);
      for (const width of [375, 768, 1440]) {
        await adminPage.setViewportSize({ width, height: 1000 });
        const menu = adminPage.getByRole("button", {name:"فتح القائمة"});
        if (width < 1024) await menu.click();
        const nav = adminPage.getByRole("navigation", { name: width < 1024 ? "أقسام لوحة التحكم" : "أقسام الإدارة", exact: true });
        await expect(nav).toHaveCount(1);
        await expect(nav.locator('a[href="/admin/settings"]')).toHaveCount(1);
        for (const destination of adminNavigationDomains(["admin"]).flatMap(({ links }) => links)
          .filter(({ href }) => href === "/admin" || href.startsWith("/admin/"))) {
          const link = nav.locator(`a[href="${destination.href}"]`);
          await link.scrollIntoViewIfNeeded();
          await link.click();
          await expect(adminPage).toHaveURL((url) => url.pathname === destination.href);
          if (width < 1024) {
            await expect(adminPage.locator("dialog.dashboard-drawer")).toBeHidden();
            await menu.click();
          }
          await expect(link).toHaveAttribute("aria-current", "page");
          await expect(link).toBeInViewport();
          await expect(adminPage.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(adminPage.locator("html")).toHaveAttribute("dir", "rtl");
          expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
        if (width < 1024) await adminPage.keyboard.press("Escape");
      }
      await adminPage.goto("/admin/settings");
      await expect(adminPage).toHaveURL(/\/admin\/settings$/);
      await expect(adminPage.getByRole("heading", { name: "إعدادات المنصة", level: 1 })).toBeVisible();
    } finally {
      await adminContext.close();
    }
  } finally {
    await admin.auth.admin.deleteUser(studentId);
    if (adminId) await admin.auth.admin.deleteUser(adminId);
  }
});

for (const role of ["admin", "manager", "teacher", "student", "parent", "customer_service", "support"]) {
  test("real session, RPC boundary and suspension for " + role, async ({ page, browser }) => {
    if (!localEnvironment) throw new Error("Missing disposable environment");
    const admin = localAdmin();
    const client = createClient(localEnvironment.url, localEnvironment.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const password = "Qa!" + randomUUID();
    const email = randomUUID() + "@example.test";
    const created = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { account_kind: "student", display_name: "Synthetic QA" },
    });
    expect(created.error).toBeNull();
    const id = created.data.user!.id;
    try {
      const provisioned = await admin.rpc("assign_created_account_role", { account_id: id, assigned_role: role });
      expect(provisioned.error).toBeNull();
      expect(provisioned.data).toBe(true);
      const assigned = await admin.from("account_roles").select("role_code").eq("user_id", id).single();
      expect(assigned.error).toBeNull();
      expect(assigned.data?.role_code).toBe(role);
      const signed = await client.auth.signInWithPassword({ email, password });
      expect(signed.error).toBeNull();
      const refreshed = await client.auth.refreshSession();
      expect(refreshed.error).toBeNull();
      expect(refreshed.data.user?.id).toBe(id);
      expect((await client.auth.getUser()).data.user?.id).toBe(id);
      const roles = await client.from("account_roles").select("role_code").eq("user_id", id);
      expect(roles.data).toEqual([{ role_code: role }]);
      const forbidden = await client.rpc("assign_created_account_role", { account_id: id, assigned_role: "admin" });
      expect(forbidden.error?.code).toBe("42501");
      const own = "/" + role.replace("_", "-");
      await login(page, email, password, own);
      const navigation = page.getByRole("navigation", { name: /أقسام الإدارة|أقسام لوحة التحكم/ });
      await expect(navigation.first()).toBeVisible();
      // Keep the authenticated state in memory and prove it works in a fresh context.
      const isolated = await browser.newContext({
        baseURL: "http://127.0.0.1:3100", storageState: await page.context().storageState(),
      });
      try {
        const restored = await isolated.newPage();
        await restored.goto(own);
        await expect(restored).toHaveURL(url => url.pathname === own);
        await expect(restored.getByRole("navigation", { name: /أقسام الإدارة|أقسام لوحة التحكم/ }).first()).toBeVisible();
      } finally {
        await isolated.close();
      }
      await page.goto(["manager", "admin"].includes(role) ? "/customer-service" : "/admin");
      await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
      const disabled = await admin.from("profiles").update({ status: "disabled" }).eq("user_id", id).select("status").single();
      expect(disabled.data?.status).toBe("disabled");
      await page.goto(own);
      await expect(page).toHaveURL(url => ["/", "/login"].includes(url.pathname));
      await expect(navigation).toHaveCount(0);
    } finally {
      const deleted = await admin.auth.admin.deleteUser(id);
      expect(deleted.error).toBeNull();
    }
  });
}
