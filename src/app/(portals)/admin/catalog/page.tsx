import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {listWindow,anyText,type ListQuery} from "@/dashboards/admin/components/admin-list-query";
import { TeacherReviews } from "@/features/teachers/teacher-reviews";
import { EditionWorkspace } from "@/features/catalog/edition-workspace";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AuthSubmit } from "@/features/auth/form-controls";
import { archiveCourse, reviewEnrollment, editCourse, deleteCourse } from "@/features/catalog/catalog-admin-actions";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/components/ui/dialog";
import { PublishedCourseCard } from "@/shared/components/published-course-card";
import { cn } from "@/shared/utils/class-names";

export default async function CatalogAdmin({ searchParams }: { searchParams: Promise<ListQuery & { notice?: string; published?: string; tab?: string; track?: string; course?: string; page?: string; edit?: string }> }) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  const query=await searchParams;
  const {notice,tab,track,course,edit}=query;
  const {page,size,start,end,term,pattern,ascending}=listWindow(query);
  const context=new URLSearchParams({page:String(page),size:String(size),q:term,dir:ascending?"asc":"desc",sort:"title"});
  const activeTrack = track === "languages" ? "languages" : "arabic";
  const showEnrollments = tab === "enrollments";
  const showArchive = tab === "archived";
  const showReview = tab === "review";
  const showCourses = !showEnrollments && !showArchive && !showReview;
  const courseId = typeof course === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(course) ? course : undefined;
  const editId = typeof edit === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(edit) ? edit : undefined;
  function courseList(db:NonNullable<typeof client>,state:"published"|"review"|"archived"){
    let request=db.from("courses").select("id,title,description,cover_path,grade_id,track,status,tutor:teacher_profiles(),discipline:subjects(),level:grades(stage_id)",{count:"exact"}).eq("status",state);
    if(state==="published"){
      request=request.eq("track",activeTrack);
      if(courseId)request=request.eq("id",courseId);
    }
    if(term)request=request.ilike("tutor.full_name",pattern).ilike("discipline.name",pattern)
      .or(anyText(["title"],pattern)+",tutor.not.is.null,discipline.not.is.null");
    if(typeof query.stage==="string"&&query.stage&&query.stage.length<=100){
      request=request.eq("level.stage_id",query.stage).not("level","is",null);
      context.set("stage",query.stage);
    }
    return request.order("title",{ascending}).order("id").range(start,end);
  }
  const [grades, subjects, requests, courses, archived, editCourseData, stages] = await Promise.all([
    showCourses ? client.from("grades").select("id,name").order("stage_id").order("position") : null,
    showCourses && editId ? client.from("subjects").select("id,name,category,active,grade_subjects(grade_id,school_system,branch,academic_year)").eq("active",true).order("position").order("name") : null,
    showEnrollments ? client.from("course_enrollments")
      .select("course_id, requester_id, student_id, learner_name, student:profiles!course_enrollments_student_id_fkey(display_name)", { count: "exact" })
       .eq("status","pending").or(term?anyText(["learner_name"],pattern):"status.eq.pending").order("created_at").order("course_id").order("requester_id").order("student_id").range(start, end) : null,
    showCourses ? courseList(client,"published"):null,
    showArchive || showReview ? courseList(client,showReview?"review":"archived"):null,
    editId ? client.from("courses").select("id,title,description,cover_path,grade_id,subject_id,track").eq("id", editId).maybeSingle() : null,
    !showEnrollments?client.from("stages").select("id,name").order("position"):null,
  ]);
  const stageFilters=[{key:"stage",label:"كل المراحل",values:Object.fromEntries((stages?.data??[]).map(s=>[s.id,s.name]))}];
  const pageCourses = courses?.data ?? [];
  if(courseId)context.set("course",courseId);
  const catalogList=<AdminRecords label={showReview?"المقررات قيد المراجعة":"المقررات المؤرشفة"} total={archived?.count??null} search="عنوان المقرر أو المدرس أو المادة" filters={stageFilters}
    columns={[{label:"المقرر",sort:"title"},{label:"المسار"}]}
    rows={(archived?.data??[]).map(item=>({id:item.id,title:item.title,cells:[item.title,item.track==="languages"?"لغات":"عربي"],details:<p className="whitespace-pre-line">{item.description}</p>}))}/>;
  return (
    <main className="dashboard-width space-y-7 pt-5 pb-10" id="main-content">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">إدارة المقررات</h1>
        <div className="flex items-center gap-2">
          {showCourses && editCourseData?.data && (
            <Dialog key={`edit-${editId}`} open>
              <DialogContent dir="rtl" className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:p-6">
                <DialogHeader className="pe-12 text-start">
                  <DialogTitle>تعديل المقرر</DialogTitle>
                  <DialogDescription>عدّل بيانات المقرر والصورة ستظهر في واجهات المقرر.</DialogDescription>
                </DialogHeader>
                <form action={editCourse} encType="multipart/form-data" className="grid gap-4">
                  <input type="hidden" name="courseId" value={editCourseData.data.id} />
                  <label className="grid gap-2 text-sm font-semibold">اسم المقرر<input name="title" className="field" minLength={3} maxLength={160} defaultValue={editCourseData.data.title} required /></label>
                  <label className="grid gap-2 text-sm font-semibold">الوصف<textarea name="description" className="field min-h-24 py-2" maxLength={3000} defaultValue={editCourseData.data.description ?? ""} /></label>
                  <label className="grid gap-2 text-sm font-semibold">غلاف المقرر (اختياري)<input name="cover" type="file" accept="image/webp,image/png,image/jpeg" className="field" /></label>
                  <p className="mt-2 text-[11px] leading-6 text-muted-foreground">PNG / JPG / WebP · حتى ٢ ميجابايت. اتركها فارغة للإبقاء على الصورة الحالية.</p>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="edit-course-grade">الصف</label>
                    <select id="edit-course-grade" name="grade" className="field" required defaultValue={editCourseData.data.grade_id}>
                      <option value="" disabled>اختر الصف</option>
                      {grades?.data?.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
                    </select>
                  </div>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="edit-course-subject">المادة</label>
                    <select id="edit-course-subject" name="subject" className="field" required defaultValue={editCourseData.data.subject_id}>
                      <option value="" disabled>اختر المادة</option>
                      {subjects?.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                    </select>
                  </div>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="edit-course-track">المسار</label>
                    <select id="edit-course-track" name="track" className="field" defaultValue={editCourseData.data.track}>
                      <option value="arabic">عربي</option>
                      <option value="languages">لغات</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <AuthSubmit>حفظ التعديل</AuthSubmit>
                    <DialogClose asChild><Button type="button" variant="outline" className="min-h-11">إلغاء</Button></DialogClose>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      <ScrollableTabs aria-label="أقسام المقررات" className="flex gap-2 overflow-x-auto border-b">
        {[
          { href: "/admin/catalog", label: "المقررات", active: showCourses },
          { href: "/admin/catalog?tab=review", label: "مقررات قيد المراجعة", active: showReview },
          { href: "/admin/catalog?tab=archived", label: "مقررات مؤرشفة", active: showArchive },
          { href: "/admin/catalog?tab=enrollments", label: "طلبات الالتحاق", active: showEnrollments },
        ].map(({ href, label, active }) => (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold",
              active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:bg-accent")}>
            {label}
          </Link>
        ))}
      </ScrollableTabs>
      {notice && notice !== "publish-failed" && <p role="status" className="rounded-lg bg-accent p-3">
        {notice === "reviewed" ? "تمت مراجعة الطلب." :
          notice === "identity-unresolved" ? "هوية الطالب في طلب الالتحاق القديم غير محسومة، ولا يمكن قبوله." :
          notice === "archived" ? "اتنقل المقرر لتبويب مقررات مؤرشفة." :
          notice === "archive-failed" ? "تعذّرت أرشفة المقرر. حدّث الصفحة وحاول مرة تانية." :
          notice === "edited" ? "تم تعديل المقرر." :
          notice === "edit-failed" ? "تعذّر تعديل المقرر. راجع البيانات وحاول مرة تانية." :
          notice === "deleted" ? "تم حذف المقرر." :
          notice === "delete-failed" ? "تعذّر حذف المقرر. قد يكون مرتبطاً باشتراكات نشطة." :
          notice === "cache-cleared" ? "تم مسح الكاش." :
          "تعذّر الحفظ. راجع البيانات وحاول مرة تانية."}
      </p>}
      {showCourses &&
        <section className="space-y-3" aria-labelledby="published-courses-title">
          <h2 id="published-courses-title" className="text-lg font-bold">المقررات المنشورة</h2>
          <ScrollableTabs aria-label="مسارات المقررات المنشورة" className="flex gap-2 border-b">
            {([{ value: "arabic", label: "عربي" }, { value: "languages", label: "لغات" }] as const).map(({ value, label }) => (
              <Link key={value} href={`/admin/catalog?track=${value}`} aria-current={activeTrack === value ? "page" : undefined}
                className={cn("inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold",
                  activeTrack === value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:bg-accent")}>
                {label}
              </Link>
            ))}
          </ScrollableTabs>
          {courses?.error ? <p role="alert">تعذّر تحميل المقررات المنشورة.</p> : <AdminRecords label="المقررات المنشورة" search="عنوان المقرر أو المدرس أو المادة" filters={stageFilters} clear={["course"]} total={courses?.count??null}
              columns={[{label:"المقرر",sort:"title"},{label:"الصف"},{label:"المسار"}]}
              rows={pageCourses.map(course=>({id:course.id,title:course.title,cells:[course.title,grades?.data?.find(g=>g.id===course.grade_id)?.name,course.track==="languages"?"لغات":"عربي"],
                details:<PublishedCourseCard course={course} grade={grades?.data?.find(({ id }) => id === course.grade_id)?.name} cover={course.cover_path ?? undefined} headingLevel={3}
                      actions={
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/admin/catalog?track=${activeTrack}&${context}&edit=${course.id}`}
                            className="inline-flex min-h-11 items-center rounded-lg border px-3 py-2" aria-label={`تعديل ${course.title}`}>تعديل
                          </Link>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button type="button" variant="outline" className="min-h-11 px-3" aria-label={`أرشفة ${course.title}`}>أرشفة</Button>
                            </DialogTrigger>
                            <DialogContent size="sm" dir="rtl">
                              <DialogHeader className="pe-12 text-start">
                                <DialogTitle>أرشفة المقرر</DialogTitle>
                                <DialogDescription>«{course.title}» هيتنقل للأرشيف ويختفي من المقررات المنشورة وصفحة التسجيل فيه.</DialogDescription>
                              </DialogHeader>
                              <form action={archiveCourse.bind(null, course.id, course.track === "languages" ? "languages" : "arabic")} className="flex flex-wrap gap-2">
                                <div><AuthSubmit pending="جارٍ الأرشفة…">تأكيد الأرشفة</AuthSubmit></div>
                                <DialogClose asChild><Button type="button" variant="outline" className="min-h-11">إلغاء</Button></DialogClose>
                              </form>
                            </DialogContent>
                          </Dialog>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button type="button" variant="outline" className="min-h-11 px-3 text-destructive" aria-label={`حذف ${course.title}`}>حذف</Button>
                            </DialogTrigger>
                            <DialogContent size="sm" dir="rtl" className="sm:p-6">
                              <DialogHeader className="pe-12 text-start">
                                <DialogTitle>حذف المقرر</DialogTitle>
                                <DialogDescription>هل أنت متأكد من حذف «{course.title}»؟ لا يمكن التراجع عن هذه الخطوة.</DialogDescription>
                              </DialogHeader>
                              <form action={deleteCourse.bind(null, course.id)} className="flex gap-2">
                                <AuthSubmit pending="جارٍ الحذف…">تأكيد الحذف</AuthSubmit>
                                <DialogClose asChild><Button type="button" variant="outline" className="min-h-11">إلغاء</Button></DialogClose>
                              </form>
                            </DialogContent>
                          </Dialog>
                        </div>
                      } />}))}/>}
        </section>
      }
      {showReview && <><EditionWorkspace admin /><TeacherReviews query={query} admin area="content" /></>}
      {showReview && (
        <section className="space-y-3" aria-labelledby="review-title">
          <h2 id="review-title" className="text-lg font-bold">المقررات قيد المراجعة حسب حالة الفهرس</h2>
          {archived?.error ? <p role="alert">تعذّر تحميل قائمة المراجعة. أعد المحاولة.</p> :
            catalogList}
        </section>
      )}
      {showArchive && (
        <section className="space-y-3" aria-labelledby="archived-courses-title">
          <h2 id="archived-courses-title" className="text-lg font-bold">مقررات مؤرشفة</h2>
          {archived?.error ? <p role="alert">تعذّر تحميل المقررات المؤرشفة.</p> : catalogList}
        </section>
      )}
      {showEnrollments && (
        <section id="enrollment-requests" className="space-y-3" aria-labelledby="enrollment-requests-title">
          <h2 id="enrollment-requests-title" className="text-lg font-bold">طلبات الالتحاق قيد المراجعة</h2>
          {requests?.error ? <p role="alert">تعذّر تحميل طلبات الالتحاق.</p> : <AdminRecords label="طلبات الالتحاق" search="اسم المتعلم المسجل في الطلب" total={requests?.count??null}
           columns={[{label:"المتعلم"},{label:"الحالة"},{label:"مرجع المقرر"}]} rows={(requests?.data??[]).map(request=>{
            const student = Array.isArray(request.student) ? request.student[0] : request.student;
            const learnerName = student?.display_name ?? request.learner_name;
            const legacyNoticeId = `legacy-identity-${request.course_id}-${request.requester_id}`;
            return {id:legacyNoticeId,title:learnerName||"طلب التحاق",cells:[learnerName,request.student_id?"قيد المراجعة":"الهوية غير محسومة",request.course_id],details:<>
                <div>
                  <p>{learnerName} · <Link className="underline" href={`/courses/${request.course_id}`}>عرض المقرر</Link></p>
                  {request.student_id === null && <p id={legacyNoticeId} className="mt-1 text-sm text-destructive">هوية الطالب في هذا الطلب القديم غير محسومة.</p>}
                </div>
                <form action={reviewEnrollment.bind(null, request.course_id, request.requester_id)} className="flex gap-2">
                  <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    name="status" value="active" disabled={request.student_id === null}
                    aria-describedby={request.student_id === null ? legacyNoticeId : undefined}>قبول</button>
                  <button className="min-h-11 rounded-lg border px-4" name="status" value="declined">رفض</button>
                </form>
              </>};
          })}/>}
        </section>
      )}

    </main>
  );
}
