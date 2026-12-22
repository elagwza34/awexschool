import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";

type Recommendation = { id: string; title: string | null; choice: string | null };
const path = "/parent/remedial-classes";

async function choose(student: string, request: string, form: FormData) {
  "use server";
  const account = await getAccount();
  const choice = form.get("choice");
  if (!account?.roles.includes("parent") || (choice !== "saved" && choice !== "declined")) redirect("/account");
  const result = await (await sessionClient(true))?.rpc("guardian_recommendation_choice", {
    p_student: student, p_request: request, p_choice: choice
  });
  if (!result || result.error || result.data !== true) redirect(path + "?student=" + encodeURIComponent(student) + "&state=failed");
  revalidatePath("/parent", "layout");
  revalidatePath("/student/remedial-classes");
  redirect(path + "?student=" + encodeURIComponent(student));
}

export async function GuardianRecommendations({student, failed}: {student: string | string[]; failed: boolean}) {
  const account = await getAccount();
  const client = await sessionClient();
  if (!account?.roles.includes("parent") || !client) redirect("/account");
  const links = await loadEnrollmentLearners(client, account.user.id);
  const child = links.state === "ready" && links.data.find(item => item.student_id === student);
  if (!child || (child.guardian_access != null && !child.guardian_access.includes("academic"))) {
    return <main id="main-content"><p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p></main>;
  }
  const canBook = child.guardian_access == null || child.guardian_access.includes("booking");
  const result = await client.rpc("guardian_recommendations", {p_student: child.student_id});
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">توصيات التقوية · {child.profiles.display_name}</h1>
    {failed && <p role="alert">تعذّر تأكيد الاختيار. راجع صلاحية الحجز وحالة التوصية.</p>}
    {result.error || !Array.isArray(result.data) ? <p role="alert">تعذّر تحميل التوصيات.</p> :
      result.data.length === 0 ? <p>لا توجد توصيات معتمدة حاليًا.</p> :
      result.data.map((item: Recommendation) => <article className="soft-card space-y-3 p-4" key={item.id}>
        <h2 className="font-bold">{item.title || "توصية تقوية"}</h2>
        <p>{item.choice === "saved" ? "محفوظة" : item.choice === "declined" ? "مرفوضة" :
          item.choice === "interested" ? "اهتمام بالحجز" : "توصية جديدة"}</p>
        {canBook && <form className="flex gap-3" action={choose.bind(null, child.student_id, item.id)}>
          <button name="choice" value="saved" className="min-h-11 rounded-lg border px-4">حفظ التوصية</button>
          <button name="choice" value="declined" className="min-h-11 rounded-lg border px-4">رفض التوصية</button>
        </form>}
      </article>)}
    {canBook && <Link className="block underline" href={"/finance?tab=orders&student="+child.student_id}>عرض الحصص المتاحة للحجز</Link>}
    <Link className="block underline" href={path}>عرض فصول التقوية</Link>
  </main>;
}
