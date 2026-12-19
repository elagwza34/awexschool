import Link from "next/link";
import { sessionClient } from "@/lib/supabase/server";
import { PageIntro } from "@/shared/components/shared";
import { LiveTeacherPhoto } from "@/shared/components/live-teacher-photo";

export const metadata = { title: "المدرسين" };

export default async function TeachersPage() {
  const client = await sessionClient();
  const response = await client?.from("teacher_profiles").select("user_id,full_name,qualification,bio,portrait_path").order("full_name");
  return <div className="container-shell py-8">
    <PageIntro title="المدرسين" />
    <Link href="/teachers/apply" className="mb-4 inline-flex min-h-11 items-center font-bold text-primary underline">انضم كمدرس</Link>
    {response?.data?.length ? <div className="grid gap-4 md:grid-cols-3">
      {response.data.map((teacher) => <Link key={teacher.user_id} href={`/teachers/${teacher.user_id}`}
        className="soft-card flex min-w-0 items-center gap-4 p-3 hover:border-primary sm:p-4 sm:[&>img]:size-24">
          <LiveTeacherPhoto name={teacher.full_name} path={teacher.portrait_path} />
          <div className="min-w-0 break-words">
            <h2 className="font-bold underline underline-offset-4">{teacher.full_name}</h2>
            <p className="line-clamp-2 text-sm text-muted-foreground">{teacher.qualification}</p>
            <p className="line-clamp-1 text-sm text-muted-foreground">{teacher.bio}</p>
          </div>
      </Link>)}
    </div> : response?.error || !response
      ? <p role="alert" className="soft-card p-5">تعذّر تحميل قائمة المدرسين حاليًا.</p>
      : <p className="soft-card p-5">لا يوجد مدرسون متاحون حاليًا.</p>}
  </div>;
}
