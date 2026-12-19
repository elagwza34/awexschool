import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AdminTeachersNav } from "@/features/teachers/admin-teachers-nav";
import { AdminTeachersRoster, teacherAccountSelect, type TeacherAccount } from "@/features/teachers/admin-teachers-roster";
import { TeacherOnboardingDialog, type TeacherApplicationDraft } from "@/features/teachers/teacher-onboarding-dialog";

export const metadata = { title: "المدرسين | لوحة الإدارة" };

export default async function AdminTeachersPage({ searchParams }: {
  searchParams: Promise<{ message?: string; application?: string; created?: string }>;
}) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "admin" || role === "owner")) redirect("/account");
  const { message, application, created } = await searchParams;
  const [teachers, subjects, grades, applicationResult] = await Promise.all([
    client.from("profiles")
      .select(teacherAccountSelect)
      .eq("account_roles.role_code", "teacher").order("display_name")
      .overrideTypes<TeacherAccount[], { merge: false }>(),
    client.from("subjects").select("id,name").order("name"),
    client.from("grades").select("id,name").order("stage_id").order("position"),
    application && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(application)
      ? client.from("teacher_applications").select("id,full_name,email,subject_id,details,created_at")
        .eq("id", application).in("status", ["pending", "accepted"]).is("teacher_user_id", null)
        .maybeSingle().overrideTypes<TeacherApplicationDraft, { merge: false }>()
      : null,
  ]);
  if(applicationResult?.data){
    const steps=await client.from("teacher_intake_records").select("kind").eq("reference",applicationResult.data.id);
    if(steps.error||steps.data?.some(r=>r.kind==="application")&&!steps.data.some(r=>r.kind==="verified")){
      redirect("/admin/teacher-applications#application-"+applicationResult.data.id);
    }
  }
  const roster = teachers.data ?? [];
  const feedback = message === "added" ? "تم إنشاء حساب المدرس."
    : message === "deleted" ? "تم حذف حساب المدرس."
    : message === "blocked" ? "تعذّر الحذف لوجود سجلات مرتبطة بالمدرس. راجع المقررات والمجموعات والحصص أو عطّل الحساب."
    : message === "invalid" ? "راجع اسم المدرس وأكّد الحذف مرة أخرى."
    : message === "self" ? "لا يمكنك حذف حسابك من هنا."
    : message === "delete-failed" ? "تعذّر حذف الحساب. راجع أدوار المدرس والسجلات المرتبطة به."
    : message === "cleanup-failed" ? "الحساب اتعمل لكن الدور ما اتحفظش. راجع دليل الحسابات قبل استخدامه."
    : message ? "تعذّر الحفظ. راجع البيانات وحاول مرة تانية." : null;

  return (
    <main id="main-content" tabIndex={-1} className="dashboard-width space-y-5 pt-5 pb-10">
      <AdminTeachersNav active="accounts" />
      {feedback && <p role="status" className="soft-card p-4">{feedback}</p>}
      {teachers.error && <p role="alert">تعذّر تحميل حسابات المدرسين.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">حسابات وملفات المدرسين</h2>
        {!subjects?.error && !grades?.error && <TeacherOnboardingDialog
          key={applicationResult?.data?.id ?? created ?? "new"} application={applicationResult?.data ?? undefined}
          subjects={subjects?.data ?? []} grades={grades?.data ?? []} />}
      </div>
      {(subjects?.error || grades?.error) && <p role="alert">تعذّر تحميل المواد والصفوف.</p>}
      {application && !applicationResult?.data && <p role="alert">طلب التقديم ده غير متاح لاستكمال إنشاء الحساب.</p>}
      {!teachers.error && <AdminTeachersRoster manage={account.roles.includes("admin")} teachers={roster} grades={grades?.data ?? []} />}
    </main>
  );
}
