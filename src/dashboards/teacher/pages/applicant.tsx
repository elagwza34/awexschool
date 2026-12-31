import {CorrectionPanel} from "@/features/teachers/correction-panel";
import {applicantOptions,correctionState} from "@/features/teachers/correction-data";
import {fieldNames,targetId} from "@/features/teachers/correction-model";
import {documentNames} from "@/features/teachers/onboarding";
import {sessionClient} from "@/lib/supabase/server";
import {ApplicantReply,EvidenceList} from "@/features/teachers/evidence-list";
import type {Onboarding} from "@/features/teachers/onboarding";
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
  const result=await (await sessionClient())?.rpc("teacher_stage_state",{ref:current.id});
  const state:Onboarding|undefined=result?.data?.files?result.data:undefined;
  const scope=await correctionState(current.id);
  const options=scope?await applicantOptions():undefined;
  const labels:Record<string,string>={accepted:"قبول مبدئي",rejected:"رفض الطلب",section:"تحديث مراجعة البيانات",file:"قرار بشأن مستند",agreement:"اتفاقية التعاون متاحة · أرفق الهوية والمؤهل",info:"مطلوب استكمال بيانات"};
  const statuses:Record<string,string>={approved:"معتمد",information:"مطلوب استكمال",reviewing:"قيد المراجعة"};
  const {title,description,Icon}=states[current.status];
  const overview=active.id==="overview";
  return <TeacherShell name={current.name} applicantSection={active.id} notifications={
    <NotificationMenu>
      {state?.notifications.map(n=><Link key={n.id} className="block rounded-lg border-b p-2 hover:bg-secondary" href={scope?.noticeTargets[n.id]?"/account/teacher#"+targetId(current.id,scope.noticeTargets[n.id]):"/account/teacher"+(["section","file","agreement"].includes(n.key)?"#documents":"#application-status")}>
       <strong>{scope?.noticeTargets[n.id]?"تحديث المراجعة · "+(fieldNames[scope.noticeTargets[n.id]]??documentNames[scope.noticeTargets[n.id]]):labels[n.key]??title}</strong><time className="block text-xs">{new Date(n.date).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time>
      </Link>)}
      <Link href="/account/teacher#application-status" className="block rounded-lg p-2 hover:bg-secondary">
        <strong className="text-primary underline">{title}</strong>
        <span className="block">{description}</span>
        {current.information.length>0&&<strong>مطلوب استكمال بيانات</strong>}
      </Link>
    </NotificationMenu>}>
    <main id="main-content" tabIndex={-1} className="dashboard-width space-y-5">
      <h1 className="text-2xl font-bold">{overview?"أهلًا، "+current.name:active.label}</h1>
      {current.information.length>0&&<section className="rounded-xl border bg-amber-50 p-4"><h2 className="font-bold">مطلوب استكمال بيانات</h2>{state?state.steps.filter(s=>s.request).map(s=>{
        const reply=state.answers?.find(a=>a.id===s.id);
        return <div key={s.id} className="my-2 whitespace-pre-wrap break-words"><p>{s.request}</p>
         {reply?<p>أُرسل ردك للمراجعة · {reply.answer}</p>:<ApplicantReply id={current.id} request={s.id}/>}</div>;
       }):current.information.map((note,i)=><p key={i} className="whitespace-pre-wrap break-words">{note}</p>)}</section>}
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
        <section id="documents" className="min-w-0 scroll-mt-24 space-y-3">
         {!!state&&<div className="grid gap-2 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
         {["البيانات الشخصية","البيانات الأكاديمية","المستندات والمؤهلات","الاتفاقية","الاعتماد النهائي"].map((label,i)=>
          <p key={label} className="grid gap-1 text-sm"><strong>{label}</strong>{state.approved?.includes(i+1)?"معتمد":state.steps.some(x=>x.step===i+1&&x.decision==="approved")?"بانتظار مراجعة الإثباتات":statuses[state.steps.find(s=>s.step===i+1)?.decision??""]??"بانتظار المراجعة"}</p>)}</div>}
         {scope&&!scope.closed&&<CorrectionPanel id={current.id} state={scope} documents={state} options={options} sent={!!(state?.files.card&&state?.files.degree)}/>}
         {current.status==="accepted"?<IdentityRequests selected={current.id} state={state}/>:state&&Object.keys(state.files).length>0&&<EvidenceList id={current.id} state={state} closed={current.status==="rejected"}/>}
        </section>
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
