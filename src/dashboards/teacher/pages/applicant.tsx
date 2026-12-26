import Link from "next/link";
import {redirect} from "next/navigation";
import {Clock3, FileCheck2, LockKeyhole, CircleAlert} from "lucide-react";
import {teacherNavigation} from "@/features/auth/teacher-sections";
import {signOut} from "@/features/auth/account-actions";
import {currentApplication} from "@/features/teachers/current-application";
import {ApplicantDashboard} from "@/features/teachers/applicant-dashboard";
import {IdentityRequests} from "@/features/teachers/intake-panels";
import {TeacherApplicationTime} from "@/features/teachers/teacher-application-time";
import {TeacherShell} from "../teacher-shell";
import {NotificationMenu} from "@/features/messaging/notification-menu";

const states={
  pending:{title:"موافقة الإدارة قيد الانتظار",description:"استلمنا طلبك. هتظهر نتيجة المراجعة هنا بمجرد صدور قرار الإدارة.",Icon:Clock3},
  accepted:{title:"تم القبول المبدئي",description:"تفعيل التدريس في انتظار استكمال إجراءات التوثيق واعتماد الإدارة.",Icon:FileCheck2},
  rejected:{title:"لم تتم الموافقة على الطلب",description:"يمكنك مراجعة بياناتك والتقديم مرة أخرى.",Icon:CircleAlert},
};

export default async function ApplicantPage({searchParams}:{searchParams:Promise<{section?:string}>}){
  const current=await currentApplication();
  if(current.state==="guest")redirect("/login");
  if(current.state==="unrelated")redirect("/account");
  if(current.state==="empty"&&!current.applicant)redirect("/teachers/apply");
  const {section}=await searchParams;
  const active=teacherNavigation.find(item=>item.id===section)??teacherNavigation[0];
  if(current.state==="active")redirect(active.href);
  if(current.state==="empty")return <TeacherShell name="مدرس" applicantSection={active.id} notifications={
    <NotificationMenu>
      <Link href="/teachers/apply" className="block rounded-lg p-2 hover:bg-secondary">
        <strong>تم تأكيد بريدك الإلكتروني</strong>
        <span className="block text-primary underline">استكمال طلب التدريس</span>
      </Link>
    </NotificationMenu>}>
    {active.id==="overview"||active.id==="account"?<ApplicantDashboard showSignOut={active.id==="account"}/>:
      <main id="main-content" tabIndex={-1} className="dashboard-width space-y-4">
        <h1 className="text-2xl font-bold">{active.label}</h1>
        <p>القسم متاح بعد استكمال طلب التدريس وموافقة الإدارة.</p>
        <Link href="/teachers/apply" className="inline-block py-3 underline">استكمال طلب التدريس</Link>
      </main>}
  </TeacherShell>;
  if(current.state==="error")return <main id="main-content" className="container-shell space-y-4 pt-24">
    <p role="alert">تعذّر تحميل بيانات طلب التدريس.</p><Link className="underline" href="/account/teacher">إعادة المحاولة</Link>
    <form action={signOut}><button className="min-h-11">تسجيل الخروج</button></form>
  </main>;
  const {title,description,Icon}=states[current.status];
  const overview=active.id==="overview";
  return <TeacherShell name={current.name} applicantSection={active.id} notifications={
    <NotificationMenu>
      <Link href="/account/teacher#application-status" className="block rounded-lg p-2 hover:bg-secondary">
        <strong className="text-primary underline">{title}</strong>
        <span className="block">{description}</span>
        {current.information.length>0&&<strong>مطلوب استكمال بيانات</strong>}
      </Link>
    </NotificationMenu>}>
    <main id="main-content" tabIndex={-1} className="dashboard-width space-y-5">
      <h1 className="text-2xl font-bold">{overview?"أهلًا، "+current.name:active.label}</h1>
      {current.information.length>0&&<section className="rounded-xl border bg-amber-50 p-4"><h2 className="font-bold">مطلوب استكمال بيانات</h2>{current.information.map((note,i)=><p key={i} className="whitespace-pre-wrap break-words">{note}</p>)}</section>}
      {overview?<section className={"flex items-start gap-3 rounded-2xl border p-5 "+(current.status==="pending"?"border-amber-200 bg-amber-50 text-amber-950":current.status==="accepted"?"border-emerald-200 bg-emerald-50 text-emerald-950":"border-red-200 bg-red-50 text-red-950")}>
        <Icon aria-hidden className="shrink-0"/>
        <div id="application-status" className="scroll-mt-24 space-y-2"><h2 className="text-lg font-bold">{title}</h2><p>{description}</p>
          {current.status==="rejected"&&<Link href="/teachers/apply" className="inline-block py-3 underline">تقديم طلب جديد</Link>}
        </div>
      </section>:null}
      {overview||active.id==="account"?<>
        <section className="soft-card grid gap-4 p-5 sm:grid-cols-2">
          <div className="space-y-2"><h2 className="font-bold">بيانات المدرس</h2><p>{current.name}</p><bdi>{current.email}</bdi></div>
          <div className="space-y-2"><h2 className="font-bold">طلب التدريس</h2><p>{current.subject}</p><TeacherApplicationTime createdAt={current.createdAt}/></div>
        </section>
        {current.status==="accepted"&&<IdentityRequests/>}
        {current.linked&&<Link href="/account" className="inline-block py-3 underline">الرجوع لحسابي الأساسي</Link>}
        {active.id==="account"&&<form action={signOut}><button className="min-h-11 rounded-xl border bg-white px-5">تسجيل الخروج</button></form>}
      </>:<section className="soft-card grid justify-items-start gap-3 p-6">
        <LockKeyhole aria-hidden className="text-primary"/>
        <h2 className="text-lg font-bold">القسم متاح بعد تفعيل حساب المدرس</h2>
        <p>{title}</p>
        <Link href="/account/teacher" className="py-2 text-primary underline">العودة للرئيسية</Link>
      </section>}
    </main>
  </TeacherShell>;
}
