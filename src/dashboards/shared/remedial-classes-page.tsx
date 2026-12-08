import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { deleteRemedialClass, openRemedialConversation, updateRemedialClass } from "@/features/remedial-classes/actions";
import { RemedialSessionSchedule } from "@/features/remedial-classes/session-schedule";

export type RemedialQuery = { class?: string; state?: string; q?: string; edit?: string; name?: string; status?: string; page?: string };
type ClassRow = {
  id: string; name: string; description: string; objectives: string; grade_id: string; subject_id: string;
  teacher_id: string | null; starts_on: string; ends_on: string; capacity: number; status: Status;
  grades: { name: string; stages: { name: string } | null } | null;
  subjects: { name: string } | null;
  teacher_profiles: { full_name: string } | null;
};
type Status = keyof typeof labels;
const labels = { draft: "مسودة", scheduled: "مجدول", active: "نشط", completed: "مكتمل", archived: "مؤرشف", cancelled: "ملغي" };
const transitions: Record<Status, Status[]> = {
  draft: ["scheduled", "cancelled"], scheduled: ["active", "cancelled"], active: ["completed", "cancelled"],
  completed: ["archived"], cancelled: ["archived"], archived: [],
};
const capabilities = { view: "العرض", create: "الإنشاء", edit: "التعديل", assign: "إسناد المدرس", members: "إدارة الطلاب", schedule: "الجداول", attendance: "الحضور", archive: "الأرشفة" };
const activities: Record<string, string> = { created: "إنشاء الفصل", edited: "تعديل الفصل", teacher: "إسناد مدرس", status: "تغيير الحالة", student_added: "إضافة طالب", student_removed: "إزالة طالب" };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const button = "min-h-11 rounded-md bg-primary px-3 text-primary-foreground";
const labelStyle = "grid min-w-0 gap-1 text-sm font-semibold";

export async function RemedialClassesPage({ path, searchParams }: { path: string; searchParams: Promise<RemedialQuery> }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account || !client) redirect("/account");
  const owner = account.roles.includes("owner");
  const role = path.split("/")[1].replace("customer-service", "customer_service");
  const managing = ["admin", "manager", "customer_service", "support"].includes(role);
  if (!account.roles.includes(role) && !(role === "admin" && owner)) redirect("/account");
  const permissions = managing && !owner
    ? await client.from("remedial_permissions").select("capability").eq("user_id", account.user.id) : null;
  const allowed = (capability: string) => managing && (owner || role === "admin" || permissions?.data?.some((grant) => grant.capability === capability));
  const id = typeof query.class === "string" && uuid.test(query.class) ? query.class : "";
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const name = typeof query.name === "string" ? query.name.trim().slice(0, 80) : "";
  const statusFilter = typeof query.status === "string" && Object.hasOwn(labels, query.status) ? query.status : "";
  const page = typeof query.page === "string" && /^[1-9]\d{0,2}$/.test(query.page) ? Number(query.page) : 1;
  const offset = (page - 1) * 25;
  const fields = "id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status";
  let listQuery = client.from("remedial_classes").select(fields).order("starts_on", { ascending: false }).order("id").range(offset, offset + 25);
  if (name) listQuery = listQuery.ilike("name", "%" + name.replace(/[\\%_]/g, "\\$&") + "%");
  if (statusFilter) listQuery = listQuery.eq("status", statusFilter);
  const [listing, record] = await Promise.all([
    !managing || allowed("view") ? listQuery : null,
    id && (!managing || allowed("view"))
      ? client.from("remedial_classes")
        .select(`${fields},grades(name,stages(name)),subjects(name),teacher_profiles(full_name)`)
        .eq("id", id).maybeSingle()
      : null,
  ]);
  const selected = (record?.data ?? null) as unknown as ClassRow | null;
  const canEdit = selected?.status === "draft" && allowed("edit") && query.edit === "1";
  const showForm = Boolean(canEdit || (!id && allowed("create")));
  const working = selected && ["draft", "scheduled", "active"].includes(selected.status);

  const isRemedialTeacher = Boolean(selected && selected.teacher_id === account.user.id);
  const isRemedialStudent = Boolean(selected && account.roles.includes("student"));
  const isRemedialParent = Boolean(selected && account.roles.includes("parent"));

  // Parent scope: parent may only view classes where a linked child has an active membership.
  // Fail closed: any authorization query error blocks access.
  let parentCanViewClass = false;
  let parentAuthError = false;
  if (isRemedialParent && selected) {
    const [linksResult, membershipsResult] = await Promise.all([
      client.from("guardian_links").select("student_id").eq("guardian_id", account.user.id),
      client.from("remedial_memberships").select("student_id").eq("class_id", selected.id).is("removed_at", null),
    ]);
    if (linksResult?.error || membershipsResult?.error) {
      parentAuthError = true;
    } else {
      const linkedStudentIds = new Set((linksResult?.data ?? []).map((l) => l.student_id));
      const classMemberIds = new Set((membershipsResult?.data ?? []).map((m) => m.student_id));
      parentCanViewClass = [...linkedStudentIds].some((id) => classMemberIds.has(id));
    }
  }

  // Student scope: student role alone must never grant class access; requires active membership.
  let studentCanViewClass = false;
  let studentAuthError = false;
  if (isRemedialStudent && selected) {
    const membershipResult = await client.from("remedial_memberships")
      .select("student_id,removed_at")
      .eq("class_id", selected.id)
      .eq("student_id", account.user.id)
      .is("removed_at", null)
      .maybeSingle();
    if (membershipResult?.error) {
      studentAuthError = true;
    } else {
      studentCanViewClass = Boolean(membershipResult?.data);
    }
  }

  // Teacher scope: teacher may only view classes currently assigned to them.
  const teacherCanViewClass = isRemedialTeacher && selected && selected.teacher_id === account.user.id;

  const authError = parentAuthError || studentAuthError;

  const canViewClass = selected && !authError && (
    managing && (owner || allowed("view"))
    || teacherCanViewClass
    || studentCanViewClass
    || parentCanViewClass
  );

  // Scheduling: only managing staff with explicit schedule capability.
  // Teachers cannot schedule sessions (RPC enforces remedial_allowed('schedule') = owner + delegated staff only).
  const canScheduleClass = Boolean(selected && !authError && managing && allowed("schedule"));

  // Conversation read: active class + authorized participant. Parents may view class details
  // but must NOT open/participate in remedial chat threads (server-side RPC enforces this).
  const canOpenConversation = Boolean(selected && selected.status === "active" && !authError && (
    teacherCanViewClass || studentCanViewClass
  ));
  const [grades, subjects, formTeachers, members, audit, teachers, students] = await Promise.all([
    showForm ? client.from("grades").select("id,name,stages(name)").order("stage_id").order("position").limit(100) : null,
    showForm ? client.from("subjects").select("id,name").order("name").limit(100) : null,
    showForm ? client.from("teacher_profiles").select("user_id,full_name,subject_id").order("full_name").limit(100) : null,
    selected && allowed("view") ? client.from("remedial_memberships").select("id,student_id,joined_at,removed_at").eq("class_id", selected.id).order("joined_at", { ascending: false }).limit(100) : null,
    selected && allowed("view") ? client.from("remedial_activity").select("id,event,created_at").eq("class_id", selected.id).order("id", { ascending: false }).limit(30) : null,
    working && allowed("assign") ? client.rpc("remedial_candidates", { p_class: selected.id, p_role: "teacher", p_query: term }) : null,
    working && allowed("members") ? client.rpc("remedial_candidates", { p_class: selected.id, p_role: "student", p_query: term }) : null,
  ]);
  const action = updateRemedialClass.bind(null, path);
  const deleteAction = deleteRemedialClass.bind(null, path);
  const href = (value: string) => path + "?" + new URLSearchParams({ class: value });
  const listHref = (value: number) => path + "?" + new URLSearchParams({ ...(name ? { name } : {}), ...(statusFilter ? { status: statusFilter } : {}), page: String(value) });
  const date = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">فصول التقوية</h1>
    {id && allowed("create") && <Link href={path} className="inline-flex min-h-11 items-center underline">إنشاء فصل تقوية</Link>}
    {query.state === "saved" && <p role="status">تم الحفظ.</p>}
    {query.state === "failed" && <p role="alert">تعذّر الحفظ. راجع البيانات والصلاحيات والسعة وحالة الفصل.</p>}
    {query.state === "conversation-unavailable" && <p role="alert">محادثة الفصل غير متاحة لحسابك الآن.</p>}
    {query.state === "deleted" && <p role="status">تم حذف الفصل.</p>}
    {managing && !allowed("view") && !allowed("create") && <p>تحتاج إلى تفويض لإدارة فصول التقوية.</p>}
    {[permissions, listing, record, grades, subjects, formTeachers, members, audit, teachers, students].some((result) => result?.error) &&
      <p role="alert">تعذّر تحميل بعض بيانات فصول التقوية.</p>}
    {listing?.data && <>
      <form action={path} className="flex flex-wrap items-end gap-2">
        <label className={labelStyle}>اسم الفصل<input type="search" name="name" defaultValue={name} maxLength={80} className="field" /></label>
        <label className={labelStyle}>الحالة<select name="status" defaultValue={statusFilter} className="field">
          <option value="">كل الحالات</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <button className={button}>تصفية</button>
      </form>
      <ul className="grid gap-2">
      {listing.data.slice(0, 25).map((row) => <li key={row.id} className="soft-card p-3">
        <Link href={href(row.id)} aria-current={id === row.id ? "page" : undefined} className="font-semibold underline">{row.name}</Link>
        <p className="text-sm">{labels[row.status as Status]} · <bdi>{row.starts_on}</bdi> – <bdi>{row.ends_on}</bdi></p>
      </li>)}
      {listing.data.length === 0 && <li>لا توجد فصول متاحة.</li>}
      </ul>
      {(page > 1 || listing.data.length > 25) && <nav aria-label="صفحات فصول التقوية" className="flex gap-3">
        {page > 1 && <Link href={listHref(page - 1)} className="inline-flex min-h-11 items-center underline">السابق</Link>}
        {page < 999 && listing.data.length > 25 && <Link href={listHref(page + 1)} className="inline-flex min-h-11 items-center underline">التالي</Link>}
      </nav>}
    </>}
    {id && !selected && record && !record.error && <p>الفصل غير متاح لحسابك.</p>}
    {selected && canViewClass && <section className="soft-card space-y-3 p-4" aria-label="تفاصيل الفصل">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">{selected.name}</h2>
        <span>{labels[selected.status]}</span>
        {selected.status === "draft" && allowed("edit") && <Link href={href(selected.id) + "&edit=1"} className="underline">تعديل</Link>}
        {selected.status === "draft" && allowed("edit") && (
          <form action={deleteAction} className="inline-flex pe-2">
            <input type="hidden" name="class" value={selected.id} />
            <button className="min-h-11 underline text-destructive">حذف الفصل</button>
          </form>
        )}
      </div>
      <p className="whitespace-pre-wrap break-words">{selected.description}</p>
      {selected.objectives && <p className="whitespace-pre-wrap break-words">{selected.objectives}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {[
          ["المرحلة", selected.grades?.stages?.name],
          ["الصف", selected.grades?.name],
          ["المادة", selected.subjects?.name],
          ["المدرس", selected.teacher_profiles?.full_name ?? (!selected.teacher_id ? "لم يتم الإسناد بعد" : null)],
        ].map(([label, value]) => value && <div key={label} className="break-words">
          <dt className="font-semibold">{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>
      <p>السعة {selected.capacity} · <bdi>{selected.starts_on}</bdi> – <bdi>{selected.ends_on}</bdi></p>
      <RemedialSessionSchedule client={client} classId={selected.id} path={path} role={role}
        canSchedule={canScheduleClass} classStatus={selected.status} state={query.state} />
      {canOpenConversation && (
        <form action={openRemedialConversation.bind(null, path)}>
          <input type="hidden" name="class" value={selected.id} />
          <button className={button}>محادثة الفصل</button>
        </form>
      )}
      {working && (allowed("assign") || allowed("members")) && <form action={path} className="flex flex-wrap gap-2">
        <input type="hidden" name="class" value={selected.id} />
        <label>اسم المدرس أو الطالب <input type="search" name="q" className="field" maxLength={80} defaultValue={term} /></label>
        <button className={button}>بحث</button>
      </form>}
      {working && [ { operation: "assign", caption: "إسناد المدرس", data: teachers?.data },
        { operation: "add", caption: "إضافة طالب", data: students?.data } ].map(({ operation, caption, data }) => data?.length > 0 &&
        <form key={operation} action={action} className="flex flex-wrap gap-2">
          <input type="hidden" name="class" value={selected.id} /><input type="hidden" name="operation" value={operation} />
          <label>{caption}<select required name="user" className="field" defaultValue="">
            <option value="" disabled>اختر حسابًا</option>
            {data.map((person: { user_id: string; display_name: string }) => <option key={person.user_id} value={person.user_id}>{person.display_name}</option>)}
          </select></label>
          <button className={button}>{caption}</button>
        </form>)}
      {transitions[selected.status].filter((status) => allowed(status === "archived" ? "archive" : "edit")).map((status) =>
        <form key={status} action={action} className="inline-flex pe-2">
          <input type="hidden" name="class" value={selected.id} /><input type="hidden" name="operation" value="status" />
          <button name="status" value={status} className={button}>تغيير الحالة إلى {labels[status]}</button>
        </form>)}
      {members?.data && <section className="space-y-2">
        <h3 className="font-bold">الطلاب وسجل العضوية</h3>
        <ul className="space-y-2">{members.data.map((member) => <li key={member.id} className="flex flex-wrap gap-2">
          <span><bdi className="break-all">{member.student_id}</bdi> · {member.removed_at ? "عضوية منتهية" : "عضوية حالية"}</span>
          {!member.removed_at && working && allowed("members") && <form action={action}>
            <input type="hidden" name="class" value={selected.id} /><input type="hidden" name="user" value={member.student_id} />
            <button name="operation" value="remove" className="min-h-11 underline">إزالة العضوية</button>
          </form>}
        </li>)}</ul>
      </section>}
      {audit?.data && <section><h3 className="font-bold">سجل النشاط</h3><ol>
        {audit.data.map((event) => <li key={event.id}>{activities[event.event] ?? event.event} · {date.format(new Date(event.created_at))}</li>)}
      </ol></section>}
    </section>}
    {showForm && grades?.data?.length && subjects?.data?.length ? <form action={action} className="soft-card grid gap-3 p-4 sm:grid-cols-2">
      <h2 className="text-lg font-bold sm:col-span-2">{canEdit ? "تعديل الفصل" : "إنشاء فصل تقوية"}</h2>
      <input type="hidden" name="operation" value="save" /><input type="hidden" name="class" value={canEdit ? selected.id : ""} />
      <label className={labelStyle}>اسم الفصل<input name="name" required minLength={3} maxLength={120} className="field" defaultValue={selected?.name} /></label>
      <label className={labelStyle}>المرحلة والصف<select name="grade" required className="field" defaultValue={selected?.grade_id ?? ""}>
        <option value="" disabled>اختر الصف</option>
        {grades.data.map((row) => <option key={row.id} value={row.id}>{(row.stages as unknown as { name?: string } | null)?.name} {row.name}</option>)}
      </select></label>
      <label className={labelStyle}>المادة<select name="subject" required className="field" defaultValue={selected?.subject_id ?? ""}>
        <option value="" disabled>اختر المادة</option>
        {subjects.data.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <label className={labelStyle}>المدرس (الكابستي)<select name="teacher" className="field" defaultValue={selected?.teacher_id ?? ""}>
        <option value="" disabled>اختر المدرس</option>
        {formTeachers?.data?.map((row: { user_id: string; full_name: string; subject_id: string }) => (
          <option key={row.user_id} value={row.user_id}>{row.full_name}</option>
        ))}
      </select></label>
      <label className={labelStyle}>السعة<input name="capacity" type="number" required min={1} max={500} className="field" defaultValue={selected?.capacity} /></label>
      <label className={labelStyle}>تاريخ البداية<input name="start" type="date" required className="field" defaultValue={selected?.starts_on} /></label>
      <label className={labelStyle}>تاريخ النهاية<input name="end" type="date" required className="field" defaultValue={selected?.ends_on} /></label>
      <label className={labelStyle}>الوصف<textarea name="description" maxLength={2000} className="field" defaultValue={selected?.description} /></label>
      <label className={labelStyle}>الأهداف<textarea name="objectives" maxLength={2000} className="field" defaultValue={selected?.objectives} /></label>
      <button className={button}>حفظ الفصل</button>
    </form> : null}
    {managing && owner && <details className="soft-card p-4">
      <summary className="min-h-11 cursor-pointer font-bold">تفويض صلاحيات فصول التقوية</summary>
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="operation" value="delegate" />
        <label>معرّف الموظف<input name="user" required className="field" maxLength={36} /></label>
        <label>الصلاحية<select name="capability" className="field">{Object.entries(capabilities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button name="granted" value="1" className={button}>منح</button><button name="granted" value="0" className={button}>سحب</button>
      </form>
    </details>}
  </main>;
}
