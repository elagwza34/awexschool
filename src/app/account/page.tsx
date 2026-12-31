import {myTeacherProfile} from "@/features/teachers/profile-status-data";
import {reviewProgress} from "@/features/teachers/profile-status";
import {ProfileBadge} from "@/features/teachers/profile-badge";
import {VideoPanel} from "@/features/teachers/introduction/dashboard";
import Link from "next/link";
import { Availability } from "@/dashboards/teacher/pages/availability";
import { OperationForm } from "@/features/teachers/operation-form";
import {LearnerRecords, OperationHistory } from "@/features/teachers/operation-history";
import { ProfileChangeForm } from "@/features/teachers/profile-review";
import { Qualifications } from "@/features/teachers/qualification-review";
import {TeacherReviews} from "@/features/teachers/teacher-reviews";
import { SecurityPolicy } from "@/features/auth/authenticator";
import { GuardianExit } from "@/features/enrollments/guardian-exit";
import { FamilyPanel } from "@/features/enrollments/family-panel";
import { requestTeacherParent } from "@/features/enrollments/enable-teacher-parent";
import { redirect } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { addUser, removeUser, signOut } from "@/features/auth/account-actions";
import { dashboardFor, dashboardRoles } from "@/features/auth/dashboard-roles";
import { LivePortalNavigation } from "@/shared/components/layout/live-portal-navigation";
import { isTeacherApplicant } from "@/features/teachers/teacher-session";
import { FinanceWorkspace } from "@/features/finance/finance-workspace";
import { InboxProvider } from "@/features/messaging/inbox-provider";
import { Notifications } from "@/features/messaging/notifications";

const labels: Record<string, string> = {
  admin: "الإدارة", manager: "مدير", support: "الدعم الفني", customer_service: "خدمة العملاء",
  teacher: "مدرس", student: "طالب", parent: "ولي أمر",
};
const messages: Record<string, string> = {
  "photo-saved": "تم تحديث الصورة الشخصية.",
  "photo-failed": "تعذر تحديث الصورة. تحقق من نوع الصورة وحجمها ثم حاول مجددًا.",
  "profile-sent": "طلب تحديث الملف قيد المراجعة.",
  "profile-failed": "تعذر تقديم الطلب. راجع رقم التواصل والبيانات المهنية.",
  unavailable: "ربط الحسابات غير متاح في النسخة الحالية.",
  "exit-requested":"تم إرسال طلب الإغلاق للمراجعة.",
  "exit-failed":"تعذّر إرسال طلب الإغلاق. راجع حالة الطلب.",
  login: "تعذّر تسجيل الدخول. راجع البريد وكلمة المرور وتأكيد البريد.",
  invalid: "راجع البيانات المطلوبة وكلمة المرور.",
  signup: "تعذّر إكمال التسجيل. جرّب مرة تانية.",
  confirm: "لو التسجيل متاح للبريد ده، راجع بريدك وافتح رابط التأكيد في نفس المتصفح.",
  callback: "رابط التأكيد انتهى أو اتفتح في متصفح مختلف.",
  denied: "صلاحية المالك مطلوبة للعملية دي.",
  "portal-denied": "اللوحة دي مخصصة للحسابات اللي عندها الدور المطلوب.",
  "section-unavailable": "القسم ده لسه مش متاح. اختار قسم من تبويبات لوحتك.",
  "add-failed": "تعذّرت إضافة المستخدم. راجع البريد والدور.",
  "cleanup-failed": "اتعمل حساب، لكن الدور المطلوب ما اتسجلش. راجع الحساب في القائمة قبل استخدامه.",
  added: "تم إنشاء المستخدم وحفظ دوره.",
  "save-failed": "تعذّر حفظ إعداد المعاينة.",
  saved: "تم حفظ إعداد المعاينة.",
  deleted: "تم حذف الحساب.",
  "delete-failed": "تعذّر حذف الحساب. حساب المالك محمي، والحسابات المرتبط بها سجلات ممكن تحتاج معالجة الروابط أولًا.",
  "signout-failed": "تعذّر تسجيل الخروج. الجلسة ما زالت ممكنة؛ جرّب مرة تانية أو أغلق المتصفح.",
  "parent-failed": "تعذّر إرسال طلب دور ولي الأمر. راجع حالة الحساب وحاول مرة أخرى.",
};

export const metadata = { title: "حساب LiveSchool" };

function Credentials({ newUser = false }: { newUser?: boolean }) {
  return <>
    <label className="grid gap-2 text-sm font-semibold">البريد الإلكتروني
      <input className="field" type="email" name="email" dir="ltr" maxLength={254} required />
    </label>
    <label className="grid gap-2 text-sm font-semibold">كلمة المرور
      <input className="field" type="password" name="password" dir="ltr" autoComplete={newUser ? "new-password" : "current-password"}
        minLength={newUser ? 12 : undefined} maxLength={newUser ? 72 : undefined} required />
    </label>
  </>;
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; page?: string; from?: string; portal?: string; hours?: string }>;
}) {
  const { message, page, from, portal, hours } = await searchParams;
  const account = await getAccount();
  if (!account?.roles.length) {
    const client = await sessionClient();
    if (account && client) {
      const { data, error } = await client.rpc("final_teacher_statement");
      if (!error && Array.isArray(data?.items)) {
        return <main id="main-content" tabIndex={-1} dir="rtl" className="mx-auto max-w-2xl space-y-6 p-6">
          <h1 className="text-2xl font-bold">كشف الحساب بعد انتهاء التعاون</h1>
          {!data.items.length && <p>لا توجد قيود مالية مسجلة.</p>}
          {data.items.map((item: {id:string;gross:string;paid:string|null;approved:string|null;replies:string[]}) =>
            <section key={item.id} className="space-y-3 rounded-xl border p-4">
              <h2>إجمالي القيد {item.gross.padStart(3,"0").replace(/(\d{2})$/, ".$1")} جنيه</h2>
              <p>{item.paid ? "تم الصرف" : item.approved ? "معتمد ولم يصرف" : "قيد المراجعة"}</p>
              {item.replies.map((reply,index) => <p key={index}>{reply}</p>)}
              <OperationForm kind="inquiry" resource={item.id}/>
            </section>)}
          <form action={signOut}><Button variant="outline">تسجيل الخروج</Button></form>
        </main>;
      }
    }
    if (client && await isTeacherApplicant(client)) redirect("/account/teacher");
    if (client && process.env.LIVESCHOOL_GOOGLE_AUTH_ENABLED==="true" &&
      (await client.rpc("google_account_state")).data==="incomplete") redirect("/account/google");
    if (!account) redirect("/login");
  }
  const dashboard = dashboardFor(account.roles);
  if (from === "login" && dashboard !== "/account") redirect(dashboard);
  const isOwner = account.roles.includes("admin");
  const accountRole = (isOwner ? "admin" : dashboardRoles.find(({ role }) => role === portal &&
    account.roles.includes(role))?.role) ??
    dashboardRoles.find(({ role }) => account.roles.includes(role) && dashboardFor([role]) === dashboard)?.role;
  const teacherStatus=accountRole==="teacher"?await myTeacherProfile():undefined;
  const parentStatus=accountRole==="teacher" && account?.roles.length===1
    ? (await (await sessionClient())?.rpc("teacher_parent_status"))?.data : null;
  const policy=isOwner?await (await sessionClient())?.rpc("teacher_mfa_policy"):null;
  const studentPolicy=isOwner?await (await sessionClient())?.rpc("student_mfa_policy"):null;
  const admin = account?.roles.includes("admin") ? ownerClient() : null;
  const pageNumber = Math.max(1, Math.min(1000, Number.parseInt(page ?? "1", 10) || 1));
  const directory = admin ? await admin.auth.admin.listUsers({ page: pageNumber, perPage: 25 }) : null;
  const testAccounts=directory?.data.users?.filter(user=>{
    const run=user.app_metadata?.qa_run;
    return typeof run==="string"&&/^[0-9a-f-]{36}$/.test(run)
      &&user.email?.startsWith("lsqa-"+run+"-")&&user.email.endsWith("@example.com");
  })??[];
  const content = (
    <main id="main-content" tabIndex={-1} className={`dashboard-width space-y-5 pb-8 ${accountRole ? "pt-5" : "pt-28"}`}>
      <h1 className="text-2xl font-bold sm:text-3xl">{account ? `حساب ${account.name}` : "حساب LiveSchool"} {teacherStatus?.complete&&<ProfileBadge/>}</h1>
      {isOwner && <Button variant="outline" asChild><Link href="/admin">لوحة الإدارة</Link></Button>}
      {message && Object.hasOwn(messages, message) && <p role="status" className="soft-card p-4 text-sm">{messages[message]}</p>}
          <dl className="soft-card grid gap-4 p-5 sm:grid-cols-3">
            <div className="min-w-0"><dt className="text-sm text-muted-foreground">الاسم</dt><dd className="mt-1 break-words font-semibold">{account.name}</dd></div>
            <div className="min-w-0"><dt className="text-sm text-muted-foreground">البريد الإلكتروني</dt><dd className="mt-1 break-all font-semibold"><bdi>{account.user.email ?? "—"}</bdi></dd></div>
            <div className="min-w-0"><dt className="text-sm text-muted-foreground">الأدوار</dt><dd className="mt-1 font-semibold">{account.roles.map((role) => labels[role] ?? role).join("، ") || "لم يُحدد دور"}</dd></div>
          </dl>
          {accountRole==="teacher" && account.roles.length===1 &&
            (parentStatus==="pending" ? <p className="soft-card p-5" role="status">طلب إضافة دور ولي الأمر قيد مراجعة الإدارة.</p>
            : parentStatus!=="none" && parentStatus!=="rejected" ? <p role="alert">تعذر تحميل حالة طلب ولي الأمر. حدّث الصفحة.</p>
            : <form action={requestTeacherParent} className="soft-card grid gap-3 p-5">
              <h2 className="text-lg font-bold">متابعة أبنائي</h2>
              <p>بعد موافقة الإدارة، استخدم نفس الحساب لمتابعة أبنائك والحجز لهم بعد اعتماد الربط. تظل مستحقات التدريس منفصلة عن مدفوعات الأسرة.</p>
              {parentStatus==="rejected" && <p>رفضت الإدارة الطلب السابق. يمكنك تقديم طلب جديد.</p>}
              <label><input type="checkbox" name="confirm" value="yes" required/> أريد إضافة دور ولي الأمر إلى حسابي الحالي</label>
              <Button type="submit" className="w-fit">طلب إضافة دور ولي أمر</Button>
            </form>)}
          {!isOwner && (accountRole!=="teacher"||account.roles.length>1) && <div className="flex flex-wrap gap-2">
            {dashboardRoles.filter(({ role }) => account.roles.includes(role)).map(({ role, label }) => (
              <Button asChild key={role} variant="outline"><Link href={dashboardFor([role])}>{label}</Link></Button>
            ))}
          </div>}
          {account.roles.includes("admin") && (
            <div>
              <form action={addUser} className="soft-card grid gap-3 p-5">
                <h2 className="text-lg font-bold">إضافة مستخدم</h2>
                <label className="grid gap-2 text-sm font-semibold">اسم المستخدم<input className="field" name="name" required minLength={2} maxLength={100} /></label>
                <Credentials newUser />
                <label className="grid gap-2 text-sm font-semibold">الدور
                  <select className="field" name="role">{Object.entries(labels).filter(([role]) => role !== "teacher").map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select>
                </label>
                <Button className="justify-self-start">إنشاء الحساب</Button>
                <Link href="/admin/teachers" className="inline-flex min-h-11 items-center text-primary underline">إنشاء حساب مدرس</Link>
              </form>
            </div>
          )}
          {directory && (
            <section className="soft-card space-y-3 p-5">
              <h2 className="text-lg font-bold">حسابات المستخدمين</h2>
              {testAccounts.length>0&&<details>
                <summary>حسابات اختبار معزولة عن قائمة الإدارة في هذه الصفحة ({testAccounts.length})</summary>
                {testAccounts.map(user=><p key={user.id}><bdi>{user.app_metadata.qa_run}</bdi> · {user.banned_until?"تاريخ نهاية الحظر "+user.banned_until:"لا يوجد تاريخ حظر"}</p>)}
              </details>}
              {directory.error ? <p role="alert">تعذّر تحميل الحسابات.</p> : (
                <>
                  <ul className="divide-y">
                    {directory.data.users.filter(user=>!testAccounts.includes(user)).map((user) => (
                      <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <bdi className="break-all text-sm">{user.email ?? user.id}</bdi>
                        {user.id !== account.user.id && user.email?.toLowerCase() !== process.env.LIVESCHOOL_OWNER_EMAIL?.trim().toLowerCase() && (
                          <form action={removeUser} className="flex flex-wrap items-center gap-3">
                            <input type="hidden" name="userId" value={user.id} />
                            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="confirmed" required /> تأكيد حذف الحساب</label>
                            <Button variant="outline">حذف</Button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-3 text-sm">
                    {pageNumber > 1 && <Link className="underline" href={`/account?page=${pageNumber - 1}`}>الصفحة السابقة</Link>}
                    {directory.data.users.length === 25 && <Link className="underline" href={`/account?page=${pageNumber + 1}`}>الصفحة التالية</Link>}
                  </div>
                </>
              )}
            </section>
          )}
          {(accountRole==="teacher"||accountRole==="student"||accountRole==="parent")&&<h2 className="ts-heading">أمان الحساب</h2>}
          {(account.roles.includes("teacher")||accountRole==="student"||accountRole==="parent"||isOwner)&&<Link className="inline-flex min-h-11 items-center underline" href="/account/mfa">إدارة تطبيق المصادقة</Link>}
          {isOwner&&typeof policy?.data==="boolean"&&<SecurityPolicy mandatory={policy.data}/>}
          {isOwner&&(typeof studentPolicy?.data==="boolean"
            ? <SecurityPolicy audience="student" mandatory={studentPolicy.data}/>
            : <p role="alert">تعذر تحميل سياسة التحقق للطلاب.</p>)}
          {accountRole === "student" && <LearnerRecords/>}
          {accountRole==="parent" && account.roles.length===1 && <GuardianExit/>}
          {accountRole==="parent" && <Link className="block font-bold text-primary underline" href="/parent/children#family">إدارة روابط الأسرة</Link>}
          {accountRole==="student"&&<div id="family" className="scroll-mt-24"><FamilyPanel role={accountRole}/></div>}
          {accountRole === "student" && <FinanceWorkspace embedded />}
          {accountRole === "teacher" && account.roles.includes("teacher") && <>
            <div className="ts-settings space-y-3"><VideoPanel/>
              <details className="soft-card p-4">
                <summary>الملف التعليمي وطلبات التعديل</summary>
                {teacherStatus&&<p>استكمال الملف · {reviewProgress([],teacherStatus).count} / 5 · {teacherStatus.missing.filter(Boolean).join(" · ")}</p>}
                <ProfileChangeForm userId={account.user.id} />
              </details>
              <details className="soft-card p-4">
                <summary>التخصصات والمؤهلات والمستندات</summary>
                <Qualifications/>
              </details>
              <details className="soft-card p-4" open={!!hours}>
                <summary>التوفر الأسبوعي</summary>
                <Availability result={hours} />
              </details>
              <details className="soft-card p-4">
                <summary>الاتفاقيات المالية وطلبات المراجعة</summary>
                <Link href="/teacher/finance" className="ts-action">مراجعة اتفاقيات أجر الحصص</Link>
                <TeacherReviews/>
              </details>
              <details className="soft-card p-4">
                <summary>متابعة الشكاوى وإنهاء التعاون</summary>
                <OperationHistory view="teacher" kind="complaint"/>
                <OperationForm resource={account.user.id} kind="termination"/>
                <OperationHistory view="teacher" kind="termination"/>
              </details>
            </div>
          </>}
          {(account.roles.includes("teacher")||accountRole==="parent") && <div className="flex flex-wrap items-center gap-3"><span>الحساب نشط</span><Link className="inline-flex min-h-11 items-center text-primary underline" href="/reset-password">إعادة تعيين كلمة المرور</Link></div>}
          <form action={signOut}><Button variant="outline">تسجيل الخروج</Button></form>
    </main>
  );
  if (!accountRole) return content;
  return (
    <InboxProvider accountId={account.user.id} roles={account.roles}>
      <LivePortalNavigation name={account.name} roles={account.roles} accountRole={accountRole} notifications={<Notifications />}>
        {content}
      </LivePortalNavigation>
    </InboxProvider>
  );
}
