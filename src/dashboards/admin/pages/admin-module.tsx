import {VideoQueue} from "@/features/teachers/introduction/dashboard";
import {AdminRecords,AdminStatus,AdminToolbar,AdminPagination,type RecordRow} from "../components/admin-records";
import {anyText,isReference,listWindow,type ListQuery} from "../components/admin-list-query";
import { AdminTeachersRoster } from "@/features/teachers/admin-teachers-roster";
import Link from "next/link";
import { pendingApplications } from "@/features/teachers/pending-applications";
import { TeacherApplications } from "./teacher-applications";
import { TeacherAccounts } from "./teacher-accounts";
import { ProfileReviewQueue } from "@/features/teachers/profile-review";
import { GroupAllocation } from "@/features/enrollments/group-allocation";
import { ChatReviewQueue } from "@/features/messaging/review-queue";
import {TeacherReviews} from "@/features/teachers/teacher-reviews";
import {LearnerRecords, AdminOperations, OperationHistory } from "@/features/teachers/operation-history";
import { TeacherParentQueue } from "@/features/enrollments/teacher-parent-queue";
import { FamilySchedule } from "@/features/reporting/family-schedule";
import { GuardianAccess } from "@/features/enrollments/guardian-access";
import { GuardianExit } from "@/features/enrollments/guardian-exit";
import { FamilyPanel } from "@/features/enrollments/family-panel";
import { ServiceControls } from "@/features/support/service-controls";
import { Qualifications } from "@/features/teachers/qualification-review";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { DeleteUserControl } from "@/dashboards/admin/components/delete-user-control";
import { AccountStatusControl } from "@/dashboards/admin/components/account-status-control";
import { AdminTabNav } from "@/dashboards/admin/components/admin-tab-nav";
import { teacherNavLinks } from "@/features/teachers/admin-teachers-nav";
import { AddUserDialog } from "@/dashboards/admin/components/add-user-dialog";
import { formatCount, formatMinorCurrency } from "@/dashboards/admin/components/overview/format";
import { StructureManager } from "@/dashboards/admin/components/structure-manager";
import { AdminGroupsManager } from "@/features/enrollments/admin-groups-manager";
import { groupEditorOptions, loadGroupManagement } from "@/features/enrollments/admin-learning-groups";
import { reviewGroupSeat } from "@/features/enrollments/live-group-seat-actions";
import { isGroupReservationExpired, reviewableGroupRequests } from "@/features/enrollments/live-group-seats";
import { Button } from "@/shared/components/ui/button";

const deleteMessages: Record<string, string> = {
  deleted: "تم الحذف بنجاح.",
  invalid: "طلب غير صالح.",
  self: "لا يمكنك تنفيذ هذا الإجراء على حسابك الحالي.",
  "last-admin": "لا يمكن تعطيل أو حذف آخر مدير في المنصة.",
  blocked: "تعذر الحذف لوجود سجلات مرتبطة (حضور/مدفوعات/تعليم) يجب الاحتفاظ بها.",
  "delete-failed": "تعذر تنفيذ الإجراء. تحقق من البيانات المرتبطة.",
  "exit-declined":"تم رفض طلب الإغلاق وإبلاغ ولي الأمر.",
  deactivated: "تم تعطيل الملف وتأكيد الحظر وعدم وجود جلسات أو رموز تحديث نشطة.",
  "status-unknown": "تعذّر تأكيد النتيجة. راجع حالة الحساب وسجل العملية قبل إعادة المحاولة.",
  "status-incomplete": "الملف معطّل. لم يكتمل التحقق من المصادقة والجلسات. أعد نفس الإجراء.",
  "status-busy": "توجد عملية معلقة. راجع السجل وأعد نفس الإجراء بعد انتهاء المهلة.",
  "status-failed": "رُفض تغيير حالة الحساب.",
  reactivated: "تم تفعيل المستخدم.",
  created: "تم إنشاء المستخدم بنجاح.",
  "create-failed": "تعذر إنشاء المستخدم. تحقق من البيانات وحاول مجددًا.",
  saved: "تم الحفظ بنجاح.",
  duplicate: "الاسم مستخدم بالفعل.",
  "in-use": "لا يمكن الحذف لوجود بيانات مرتبطة بهذا العنصر.",
  failed: "تعذر التنفيذ. تحقق من البيانات وحاول مجددًا.",
  "group-approved": "تم قبول الطلب وتفعيل عضوية الطالب.",
  "group-rejected": "تم رفض الطلب وإتاحة المقعد.",
  "group-review-failed": "تعذرت مراجعة الطلب. تحقق من حالة الطلب والمجموعة.",
};


const dateFormat = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
const statuses: Record<string, string> = {
  active: "نشط", disabled: "موقوف", pending: "معلّق",
  present: "حاضر", absent: "غائب", late: "متأخر",
  new: "جديد", "in-progress": "قيد المعالجة", resolved: "تم الحل",
};

const directoryTabs = [
  { key: "student", label: "الطلاب" },
  { key: "teacher", label: "المدرسون" },
  { key: "parent", label: "أولياء الأمور" },
  { key: "admin", label: "المشرفون" },
  { key: "archived", label: "الأرشيف" },
];
const structureTabs = [
  { key: "stages", label: "المراحل التعليمية" },
  { key: "grades", label: "الصفوف الدراسية" },
  { key: "subjects", label: "المواد الدراسية" },
];

type Item = { id: string; label: string; detail?: string; href?: string; userId?: string; tab?: string; status?: string; reviewGroup?: boolean };

export type AdminModuleQuery = ListQuery & { access?:string; tab?: string; page?: string; q?: string; session?: string; group?: string; active?: string; message?: string; blocked?: string; view?: string; application?: string; created?: string; filter?: string; status?: string; saved?: string };

export default async function AdministrationModule({ module, searchParams }: {
  module: "approvals" | "people" | "structure" | "groups" | "attendance" | "service" | "system" | "search";
  searchParams: Promise<AdminModuleQuery>;
}) {
  const [account, query] = await Promise.all([getAccount(), searchParams]);
  if (!account?.roles.some((role) => role === "admin")) redirect("/account");
  const privileged = ownerClient();
  const session = await sessionClient();
  const {page,size:pageSize,start,end,ascending}=listWindow(query);
  const records:RecordRow[]=[];
  let total:number|null=null;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const pattern = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const sessionId = uuid.test(query.session ?? "") ? query.session : undefined;
  const groupId = uuid.test(query.group ?? "") ? query.group : undefined;
  const items: Item[] = [];
  let custom: ReactNode = null;
  let links: { id: string; href: string; label: string }[] = [];
  let activeLink = "";
  let failed = false;
  let more = false;
  let title = "";

  if (module === "approvals") {
    title = "الطلبات والموافقات";
    const [dues, teacherApps, enrollments, groupRequests, remedialMembers, review] = await Promise.all([
      privileged?.from("teacher_earnings").select("amount_minor", { count: "exact" }).is("paid_at", null),
      privileged ? pendingApplications(privileged) : null,
      privileged?.from("course_enrollments").select("*", { head: true, count: "exact" }).eq("status", "pending"),
      privileged ? reviewableGroupRequests(privileged) : null,
      privileged?.from("remedial_join_requests").select("*", { head: true, count: "exact" }).eq("status", "pending"),
      privileged?.from("courses").select("*", { head: true, count: "exact" }).eq("status", "review"),
    ]);
    failed = [dues, teacherApps, enrollments, groupRequests, remedialMembers, review].some(
      (result) => !result || Boolean(result.error),
    );
    const duesMinor = !dues?.data || dues.error || dues.count !== dues.data.length
      ? null
      : (dues?.data ?? []).reduce(
          (sum, row) => sum + Number((row as { amount_minor: number }).amount_minor),
          0,
        );
    const boxes = [
      { id: "review", title: "مقررات قيد المراجعة", value: formatCount(review?.count ?? null), href: "/admin/catalog?tab=review" },
      { id: "dues", title: "إجمالي مستحقات المدرسين", value: formatMinorCurrency(duesMinor), href: "/finance" },
      { id: "teachers", title: "طلبات المدرسين", value: formatCount(teacherApps?.count ?? null), href: "/admin/people?tab=teacher&view=applications&filter=pending" },
      { id: "enrollments", title: "طلبات الالتحاق", value: formatCount(enrollments?.count ?? null), href: "/admin/catalog?tab=enrollments" },
      { id: "groups", title: "طلبات الانضمام للمجموعات", value: formatCount(groupRequests?.count ?? null), href: "/admin/group-requests" },
      { id: "remedial", title: "طلبات الانضمام لفصول التقوية", value: formatCount(remedialMembers?.count ?? null), href: "/admin/remedial-classes" },
    ];
    const reviewLinks = [
      ["/admin/people?tab=teacher&view=reviews", "الملفات والمؤهلات والتخصصات"],
      ["/admin/people?tab=teacher&view=cooperation", "إنهاء التعاون"],
      ["/admin/groups?tab=allocation", "توزيع الطلاب"],
      ["/admin/schedule", "الحصص والمزودون والتسجيلات"],
      ["/admin/attendance?tab=rules", "قواعد الحضور والأعذار"],
      ["/admin/service", "المحادثات والشكاوى والمتابعة"],
      ["/finance?tab=operations", "وسائل الاستلام والاستفسارات المالية"],
    ];
    custom = (
      <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-3">
        {boxes.map((box) => (
          <li key={box.id} className="min-w-0">
            <Link
              href={box.href}
              className="soft-card flex h-full flex-col gap-1 p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="text-[13px] font-semibold leading-snug text-muted-foreground">{box.title}</span>
              <span className="text-2xl font-bold tabular-nums">{box.value}</span>
              <span className="mt-auto text-[11px] font-semibold text-primary">عرض</span>
            </Link>
          </li>
        ))}
      </ul>
      <VideoQueue query={query}/>
      <nav aria-label="مراجعات الأقسام" className="flex flex-wrap gap-2">
        {reviewLinks.map(([href, label]) => <Link className="rounded-lg border bg-white px-4 py-3 text-sm font-semibold hover:bg-secondary" key={href} href={href}>{label}</Link>)}
      </nav>
      </>
    );
  } else if (module === "people") {
    title = "إدارة المستخدمين";
    const tab = directoryTabs.find(({ key }) => key === query.tab) ?? directoryTabs[0];
    links = directoryTabs.map(({ key, label }) => ({ id: "tab-" + key, label, href: "/admin/people?tab=" + key }));
    activeLink = "tab-" + tab.key;
    if (tab.key === "teacher") {
      const view = teacherNavLinks.find(item => item.id === query.view)?.id ?? "accounts";
      custom = (
        <div className="min-w-0 space-y-4">
          <AdminTabNav label="أقسام إدارة المدرسين" items={teacherNavLinks} active={view} />
          {view === "applications" ? <TeacherApplications searchParams={searchParams} /> :
            view === "reviews" ? <>
              {query.message === "invalid-review" && <p role="alert">تعذر حفظ القرار. تحقق من سبب الرفض وحالة الطلب.</p>}
              {query.message === "reviewed" && <p role="status">تم تسجيل قرار المراجعة.</p>}
              {account.roles.includes("admin") && <TeacherParentQueue query={query} message={query.message}/>}
              <ProfileReviewQueue query={query} />
              <Qualifications query={query} admin message={query.message} />
              <TeacherReviews query={query} admin area="specialization" />
            </> : view === "cooperation" ? <OperationHistory view="admin" kind="termination" /> :
            view === "finance" ? <Link href="/finance?tab=operations">عرض المستحقات</Link> :
            <TeacherAccounts searchParams={searchParams} />}
        </div>
      );
    } else {
      custom = <AdminTeachersRoster key={tab.key} tab={tab.key} query={query} />;
    }
  } else if (module === "structure") {
    title = "الهيكل التعليمي";
    const tab = structureTabs.find(({ key }) => key === query.tab) ?? structureTabs[0];
    links = structureTabs.map(({ key, label }) => ({ id: "tab-" + key, label, href: "/admin/structure?tab=" + key }));
    activeLink = "tab-" + tab.key;
    if (tab.key === "subjects") {
      const [subjects, levels, grades] = await Promise.all([
        privileged?.from("subjects").select("id,name,image_path,subject_code,name_en,description,category,languages,position,active,catalog_revision,grade_subjects(grade_id,school_system,branch,academic_year)").order("position").order("name"),
        session?.from("stages").select("id,name").order("position"),
        session?.from("grades").select("id,name,stage_id").order("position"),
      ]);
      failed = !subjects || !grades || !levels || !!(subjects.error || grades.error || levels.error);
      if (!failed) custom = <StructureManager kind="subjects" items={subjects?.data??[]} stages={levels?.data??[]} grades={grades?.data??[]}/>;
    } else {
    const [result, stages] = await Promise.all([
        tab.key === "grades"
          ? session?.from("grades").select("id,name,stage_id,image_path",{count:"exact"}).ilike("name",pattern).order("name",{ascending}).order("id").range(start,end)
        : tab.key === "stages"
          ? session?.from("stages").select("id,name,image_path",{count:"exact"}).ilike("name",pattern).order("name",{ascending}).order("id").range(start,end)
          : session?.from(tab.key).select("id,name,image_path",{count:"exact"}).ilike("name",pattern).order("name",{ascending}).order("id").range(start,end),
      tab.key === "grades" ? session?.from("stages").select("id,name").order("name") : null,
    ]);
    failed = !result || Boolean(result.error);
    custom = (
      <StructureManager
        kind={tab.key as "stages" | "grades" | "subjects"}
        items={result?.data ?? []} total={result?.count??null}
        stages={stages?.data ?? []}
      />
    );
    }
  } else if (module === "groups") {
    title = "المجموعات التعليمية";
    const tab = query.tab === "allocation" ? "allocation" : query.tab === "requests" ? "requests" : "groups";
    links = [
      { id: "groups", href: "/admin/groups", label: "المجموعات" },
      { id: "requests", href: "/admin/groups?tab=requests", label: "طلبات الانضمام" },
    ];
    links.push({ id: "allocation", href: "/admin/groups?tab=allocation", label: "توزيع الطلاب" });
    activeLink = tab;
    if (tab === "allocation") {
      custom = <><OperationHistory view="admin" kind="transfer"/><GroupAllocation message={query.message} /></>;
    } else if (tab === "requests") {
      let requests = privileged?.from("group_join_requests")
        .select(term&&!isReference(term)?"id,status,fee_minor,created_at,expires_at,reviewed_at,learning_groups!inner(name),student:profiles!group_join_requests_student_id_fkey(display_name)":"id,status,fee_minor,created_at,expires_at,reviewed_at,learning_groups(name),student:profiles!group_join_requests_student_id_fkey(display_name)",{count:"exact"})
        .order(query.sort==="fee_minor"?"fee_minor":"created_at",{ascending:query.sort?ascending:false}).order("id").range(start,end);
      if(term)requests=isReference(term)?requests?.eq("id",term):requests?.ilike("learning_groups.name",pattern);
      if(query.state)requests=requests?.eq("status",query.state);
      const result=await requests;
      total=result?.count??null;
      failed = !result || Boolean(result.error);
      const reqStatuses: Record<string, string> = { reserved: "محجوز", expired: "منتهي", paid: "مدفوع", approved: "مقبول", rejected: "مرفوض" };
      const money = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
      type JoinRequestRow = { id: string; status: string; fee_minor: number; created_at: string; expires_at: string; reviewed_at: string | null; learning_groups: { name: string } | { name: string }[] | null; student: { display_name: string } | { display_name: string }[] | null };
      for (const row of (result?.data ?? []).slice(0, pageSize) as unknown as JoinRequestRow[]) {
        const groupRel = Array.isArray(row.learning_groups) ? row.learning_groups[0] : row.learning_groups;
        const studentRel = Array.isArray(row.student) ? row.student[0] : row.student;
        const expiry = new Date(row.expires_at);
        const hasExpiry = Number.isFinite(expiry.getTime());
        const expired = row.status === "reserved" && isGroupReservationExpired(row.expires_at);
        const state=expired?"expired":row.status;
        const title=[studentRel?.display_name,groupRel?.name].filter(Boolean).join(" · ")||"طلب انضمام";
        records.push({id:row.id,title,cells:[studentRel?.display_name,groupRel?.name,
          <AdminStatus key="state" tone={state==="approved"?"success":state==="paid"?"info":state==="reserved"?"pending":"neutral"}>{reqStatuses[state]??state}</AdminStatus>,
          money.format((row.fee_minor??0)/100),dateFormat.format(new Date(row.created_at))],
          details:<div className="space-y-2"><bdi>{row.id}</bdi>
           {row.reviewed_at?<p>المراجعة · {dateFormat.format(new Date(row.reviewed_at))}</p>:hasExpiry&&row.status==="reserved"?<p>انتهاء الحجز · {dateFormat.format(expiry)}</p>:null}
          </div>,actions:row.status==="paid"||(row.status==="reserved"&&!expired)?<>
           <form action={reviewGroupSeat.bind(null,row.id,true)}><Button type="submit">قبول</Button></form>
           <form action={reviewGroupSeat.bind(null,row.id,false)}><Button type="submit" variant="outline">رفض</Button></form>
          </>:null});
      }
      if(!failed)custom=<AdminRecords label="طلبات الانضمام" total={total} search="اسم المجموعة أو مرجع الطلب" rows={records}
        filters={[{key:"state",label:"حالة الحجز المسجلة",values:reqStatuses}]}
        columns={[{label:"الطالب"},{label:"المجموعة"},{label:"الحالة"},{label:"الاشتراك",sort:"fee_minor",numeric:true},{label:"تقديم الطلب",sort:"created_at"}]}/>;
    } else {
      const data = privileged && await loadGroupManagement(privileged, {
        listOnly:true,namePattern: term ? pattern : undefined, groupId, active: query.active === "1", inactive: query.active==="0", start, end, ascending,
      });
      failed = !data;
      if (data) {

        const saved = uuid.test(query.saved ?? "") ? query.saved : undefined;
        custom = <AdminGroupsManager loadOptions={groupEditorOptions} key={saved ?? query.message} {...data} rows={data.rows.slice(0, pageSize)} saved={saved} redirectTo="/admin/groups" />;
      }
    }
  } else if (module === "attendance") {
    title = "الحضور والغياب";
    links = [{ id: "schedule", href: "/admin/schedule", label: "جدول الحصص" }];
    let read = privileged?.from("session_attendance").select("session_id,student_id,status,marked_at,class_sessions!inner(title,group_id),profiles!session_attendance_student_id_fkey(display_name)")
      .order("marked_at", { ascending: false }).order("session_id").order("student_id").range(start, start + pageSize);
    if (sessionId) read = read?.eq("session_id", sessionId);
    if (groupId) read = read?.eq("class_sessions.group_id", groupId);
    const result = await read;
    failed = !result || Boolean(result.error);
    more = (result?.data?.length ?? 0) > pageSize;
    for (const row of result?.data?.slice(0, pageSize) ?? []) {
      const lesson = row.class_sessions as unknown as { title: string } | null;
      const student = row.profiles as unknown as { display_name: string } | null;
      items.push({ id: row.session_id + row.student_id, label: student?.display_name ?? "سجل حضور", detail: [lesson?.title, statuses[row.status] ?? row.status, dateFormat.format(new Date(row.marked_at))].filter(Boolean).join(" · ") });
    }
  } else if (module === "service") {
    title = "دعم العملاء";
    links = [{ id: "messages", href: "/messages", label: "صندوق المحادثات" }, { id: "reports", href: "/reports?domain=operations", label: "تقارير العمليات" }];
    const scoped = account.roles.includes("admin") ? privileged : session;
    const categories:Record<string,string>={general:"عام",technical:"دعم فني",registration:"التسجيل",enrollment:"الاشتراك"};
    let tickets=scoped?.from("support_requests").select("id,title,status,created_at,service_category",{count:"exact"})
      .order(query.sort==="title"?"title":"created_at",{ascending:query.sort?ascending:false}).order("id").range(start,end);
    if(term) tickets=isReference(term)?tickets?.or("id.eq."+term+",requester_id.eq."+term):tickets?.or(anyText(["title","contact_name","contact_email"],pattern));
    if(query.state)tickets=tickets?.eq("status",query.state);
    if(query.category)tickets=tickets?.eq("service_category",query.category);
    const result=await tickets;
    failed=!result||!!result.error;
    if(!failed)custom=<AdminRecords label="طلبات الدعم" search="العنوان أو مقدم الطلب أو البريد أو المرجع" total={result?.count??null}
      filters={[{key:"category",label:"كل التصنيفات",values:categories},{key:"state",label:"كل الحالات",values:{new:"جديد","in-progress":"قيد المعالجة",resolved:"تم الحل"}}]}
      columns={[{label:"الموضوع",sort:"title"},{label:"التصنيف"},{label:"الحالة"},{label:"تاريخ الطلب",sort:"created_at"}]}
      rows={(result?.data??[]).map(row=>({id:row.id,title:row.title,cells:[row.title,categories[row.service_category]??row.service_category,
       <AdminStatus key="state" tone={row.status==="resolved"?"success":row.status==="new"?"pending":"info"}>{statuses[row.status]??row.status}</AdminStatus>,
       dateFormat.format(new Date(row.created_at))],details:<bdi>{row.id}</bdi>}))}/>;
  } else if (module === "system") {
    title = "حالة النظام";
    const result = await session?.from("stages").select("id").limit(1);
    items.push(
      { id: "app", label: "التطبيق", detail: "استجابت هذه الصفحة لطلبك" },
      { id: "db", label: "اتصال قاعدة البيانات", detail: result && !result.error ? "نجح فحص القراءة" : "فحص القراءة غير متاح" },
      { id: "backup", label: "النسخ الاحتياطي والاستعادة", detail: "لا توجد نتيجة استعادة حديثة موثّقة في هذه الواجهة" },
    );
  } else {
    title = "البحث في الإدارة";
    if (term.length >= 2) {
      const courses=await
        session?.from("courses").select("id,title,track",{count:"exact"}).eq("status", "published").ilike("title", pattern)
          .order("title").order("id").range(start,end);
      const offset=Math.max(0,start-(courses?.count??0));
      const remaining=pageSize-(courses?.data?.length??0);
      const groups=await session?.from("learning_groups").select("id,name",{count:"exact",head:remaining===0}).eq("active",true).ilike("name",pattern)
        .order("name").order("id").range(offset,offset+Math.max(0,remaining-1));
      failed = !courses || !groups || Boolean(courses.error || groups.error);
      total=failed?null:(courses?.count??0)+(groups?.count??0);
      for (const row of courses?.data?.slice(0, pageSize) ?? []) items.push({
        id: "course-" + row.id, label: row.title, detail: "مقرر منشور",
        href: "/admin/catalog?" + new URLSearchParams({ track: row.track, course: row.id }),
      });
      for (const row of groups?.data?.slice(0,remaining) ?? []) items.push({
        id: "group-" + row.id, label: row.name, detail: "مجموعة تعليمية", href: "/admin/groups?group=" + row.id,
      });
    }
  }

  const path = "/admin/" + module;
  const pageLink = (next: number) => path + "?" + new URLSearchParams({
    ...(query.tab ? { tab: query.tab } : {}), ...(term ? { q: term } : {}),
    ...(groupId ? { group: groupId } : {}), ...(sessionId ? { session: sessionId } : {}),
    ...(query.active === "1" ? { active: "1" } : {}), page: String(next),
  });
  const linkClass = "inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-semibold hover:bg-secondary";
  const blockedTables = (query.blocked ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex items-center gap-2">
        {module === "people" && query.tab !== "teacher" && (
          <AddUserDialog
            defaultRole={query.tab && ["student", "parent", "teacher", "admin"].includes(query.tab) ? query.tab : "student"}
          />
        )}
      </div>
    </div>
    {blockedTables.length > 0 ? (
      <p role="alert" className="text-sm font-semibold text-destructive">
        تعذر الحذف النهائي لوجود سجلات مرتبطة يجب الاحتفاظ بها في: {blockedTables.join("، ")}.
        استخدم «تعطيل» بدلًا من الحذف لإيقاف الحساب مع الحفاظ على البيانات.
      </p>
    ) : query.message && deleteMessages[query.message] ? (
      <p role="status" className="text-sm font-semibold text-primary">{deleteMessages[query.message]}</p>
    ) : null}
    {links.length > 0 && <AdminTabNav label="روابط القسم" items={links} active={activeLink} />}
    {module==="service"&&account.roles.includes("admin")&&<ServiceControls message={query.message}/>}
    {module === "service" && account.roles.includes("admin") && <>
      <ChatReviewQueue />
      <OperationHistory view="admin" kind="attendance_review"/>
      <AdminOperations />
    </>}
    {module==="people"&&query.tab==="parent"&&account.roles.includes("admin")&&<GuardianExit admin/>}
    {module==="people"&&query.tab==="student"&&account.roles.includes("admin")&&<><FamilyPanel role="admin"/><GuardianAccess message={query.access}/><FamilySchedule/><LearnerRecords admin/></>}
    {module==="search"&&<AdminToolbar search="اسم مقرر منشور أو مجموعة نشطة" total={term.length>=2?total:undefined}/>}

    {failed && <p role="alert">تعذر تحميل بعض البيانات. حاول مرة أخرى.</p>}
    {custom ?? (items.length > 0 ? <ul className="divide-y rounded-lg border bg-white">
      {items.map(({ id, label, detail, href, userId, tab, status, reviewGroup }) => <li key={id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 break-words p-4">
        <div className="min-w-0">
          {href ? <Link href={href} className="font-semibold underline">{label}</Link> : <p className="font-semibold">{label}</p>}
          {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
        </div>
        {userId && tab && (
          <div className="flex shrink-0 items-center gap-1">
            <AccountStatusControl userId={userId} tab={tab} name={label} status={status} />
            <DeleteUserControl userId={userId} tab={tab} name={label} />
          </div>
        )}
        {reviewGroup && <div className="flex gap-2">
          <form action={reviewGroupSeat.bind(null, id, true)}><Button type="submit">قبول</Button></form>
          <form action={reviewGroupSeat.bind(null, id, false)}><Button type="submit" variant="outline">رفض</Button></form>
        </div>}
      </li>)}
    </ul> : !failed && module !== "approvals" && <p>{module === "search" && term.length < 2
      ? "أدخل حرفين على الأقل للبحث في المقررات المنشورة والمجموعات النشطة." : "لا توجد نتائج مطابقة."}</p>)}
    {module==="search"&&term.length>=2&&<AdminPagination total={total}/>}
    {module === "attendance" && (page > 1 || more) && <nav aria-label="صفحات النتائج" className="flex gap-2">
      {page > 1 && <Link className={linkClass} href={pageLink(page - 1)}>السابق</Link>}
      {more && page < 999 && <Link className={linkClass} href={pageLink(page + 1)}>التالي</Link>}
    </nav>}
  </main>;
}
