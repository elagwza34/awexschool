import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AdminTeachersRoster, teacherAccountSelect, type TeacherAccount } from "@/features/teachers/admin-teachers-roster";
import { TeacherOnboardingDialog, type TeacherApplicationDraft } from "@/features/teachers/teacher-onboarding-dialog";


export async function TeacherAccounts({ searchParams }: {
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
    client.from("subjects").select("id,name,category,active,grade_subjects(grade_id,school_system,branch,academic_year)").eq("active",true).order("position").order("name"),
    client.from("grades").select("id,name").order("stage_id").order("position"),
    application && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(application)
      ? client.from("teacher_applications").select("id,full_name,email,subject_id,details,created_at")
        .eq("id", application).eq("status", "accepted").is("teacher_user_id", null)
        .maybeSingle().overrideTypes<TeacherApplicationDraft, { merge: false }>()
      : null,
  ]);
  if(applicationResult?.data){
    const steps=await client.from("teacher_intake_records").select("kind").eq("reference",applicationResult.data.id);
    if(steps.error||steps.data?.some(r=>r.kind==="application")&&!steps.data.some(r=>r.kind==="verified")){
      redirect("/admin/people?tab=teacher&view=applications&application="+applicationResult.data.id);
    }
  }
  const roster = teachers.data ?? [];
  const feedback = message === "added" ? "تم إنشاء حساب المدرس."
    : message === "cleanup-failed" ? "الحساب اتعمل لكن الدور ما اتحفظش. راجع دليل الحسابات قبل استخدامه."
    : null;

  return (
    <section className="min-w-0 space-y-4">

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
    </section>
  );
}
