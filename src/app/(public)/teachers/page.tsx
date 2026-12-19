import Link from "next/link";
import { sessionClient } from "@/lib/supabase/server";
import { PageIntro } from "@/shared/components/shared";
import { PublicDirectory } from "@/features/teachers/public-directory";

export const metadata = { title: "المدرسين" };

export default async function TeachersPage() {
  const client = await sessionClient();
  const response = await client?.from("teacher_profiles").select("user_id,full_name,subjects(name),bio,portrait_path").order("full_name");
  return <div className="container-shell py-8">
    <PageIntro title="المدرسين" />
    {response?.data ? <PublicDirectory teachers={response.data.map(teacher => ({
      id: teacher.user_id,
      name: teacher.full_name,
      subject: (Array.isArray(teacher.subjects) ? teacher.subjects[0] : teacher.subjects)?.name?.trim() ?? "",
      bio: teacher.bio,
      photo: teacher.portrait_path,
    }))} /> : <>
      <Link href="/teachers/apply" className="mb-4 inline-flex min-h-11 items-center font-bold text-primary underline">انضم كمدرس</Link>
      <p role="alert" className="soft-card p-5">تعذّر تحميل قائمة المدرسين حاليًا.</p>
    </>}
  </div>;
}
