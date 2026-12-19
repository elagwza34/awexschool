import {IdentityRequests} from "@/features/teachers/intake-panels";
import { ApplicationFields } from "@/features/teachers/application-fields";
import { redirect } from "next/navigation";
import Link from "next/link";
import { FormMessage } from "@/features/auth/auth-card";
import { sessionClient } from "@/lib/supabase/server";
import { LiveApplicationForm } from "@/features/teachers/live-application-form";
import { readTeacherSessionAccount } from "@/features/teachers/teacher-session";
import { TeacherApplicantSignupForm } from "@/features/teachers/teacher-applicant-signup-form";
import { GoogleButton } from "@/features/auth/google-button";
import { googleConfig } from "@/features/auth/google-config";
import { signOut } from "@/features/auth/account-actions";
import { Button } from "@/shared/components/ui/button";

export const metadata = { title: "انضم كمدرس" };

const fields = [
  ["fullName", "الاسم الكامل", "text", "name", 160],
  ["phone", "رقم الهاتف", "tel", "tel", 25],
] as const;

export default async function TeacherApplicationPage({ searchParams }: { searchParams: Promise<{ message?: string; lang?:string }> }) {
  const { message,lang } = await searchParams;
  if (message === "confirm") redirect("/register?message=confirm");
  const client = await sessionClient();
  const account = client ? await readTeacherSessionAccount(client, true) : null;
  const linkedAccount = account?.roles.some((role) => role === "student" || role === "parent");
  const applicant = account?.applicant === true;
  const [subjects, stages, grades] = client && (linkedAccount || applicant) ? await Promise.all([
    client.from("subjects").select("id,name").order("name"),
    client.from("stages").select("id,name").order("position"),
    client.from("grades").select("id,name,stage_id,position").order("stage_id").order("position"),
  ]) : [];
  const available = !!subjects?.data?.length && !!grades?.data?.length;
  return <div className="container-shell max-w-3xl py-10">
    <h1 className="text-3xl font-bold">انضم كمدرس</h1>
    <p className="mt-3 text-sm leading-7 text-muted-foreground">عرّفنا بتخصصك وخبرتك. بعد الإرسال هتستلم رقم متابعة للطلب.</p>
    <IdentityRequests/>
    <section className="soft-card mt-6 p-5 sm:p-8">
      {!client ? <FormMessage error>تقديم المدرسين غير متاح حاليًا.</FormMessage>
        : !account ? <div className="grid gap-4">
          <h2 className="text-xl font-bold">ابدأ طلب التدريس</h2>
          {googleConfig()&&<GoogleButton intent="teacher_applicant" en={lang==="en"} message={message}/>}
          <TeacherApplicantSignupForm />
          <Link className="font-semibold text-primary underline" href="/login?next=%2Fteachers%2Fapply">تسجيل الدخول</Link>
        </div>
        : !linkedAccount && !applicant ? <FormMessage error>لا يمكن إرسال طلب تدريس من هذا الحساب.</FormMessage>
        : !available ? <FormMessage error>تقديم المدرسين غير متاح حاليًا.</FormMessage>
        : <LiveApplicationForm>
        <p className="rounded-lg border p-3 text-sm leading-7">سيتم تسجيل الطلب بالبريد الإلكتروني المؤكد لحسابك.</p>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-bold">البيانات الشخصية</legend>
          {fields.map(([name, label, type, autoComplete, maxLength]) => <label key={name} className="grid gap-2 text-sm font-semibold">
            {label}<input name={name} type={type} autoComplete={autoComplete} dir={type === "tel" ? "ltr" : undefined}
              maxLength={maxLength} className="field" required defaultValue={name==="fullName"?account.name||undefined:undefined} />
          </label>)}
        </fieldset>
        <ApplicationFields subjects={subjects.data??[]} grades={grades.data??[]} stages={stages?.data??[]}/>
      </LiveApplicationForm>}
      <Link className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline" href="/teachers/track">متابعة طلب تقديم</Link>
      {applicant && <form action={signOut} className="mt-3"><Button variant="outline">تسجيل الخروج</Button></form>}
    </section>
  </div>;
}
