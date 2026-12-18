import { EditionWorkspace } from "@/features/catalog/edition-workspace";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AuthSubmit } from "@/features/auth/form-controls";
import { archiveCourse, assignDraft, reviewEnrollment, editCourse, deleteCourse } from "@/features/catalog/catalog-admin-actions";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/components/ui/dialog";
import { PublishedCourseCard } from "@/shared/components/published-course-card";
import { cn } from "@/shared/utils/class-names";

export default async function CatalogAdmin({ searchParams }: { searchParams: Promise<{ notice?: string; published?: string; tab?: string; track?: string; course?: string; page?: string; edit?: string }> }) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  const { notice, published, tab, track, course, page, edit } = await searchParams;
  const activeTrack = track === "languages" ? "languages" : "arabic";
  const showEnrollments = tab === "enrollments";
  const showArchive = tab === "archived";
  const showReview = tab === "review";
  const showCourses = !showEnrollments && !showArchive && !showReview;
  const pageNum = typeof page === "string" && /^[1-9]\d{0,6}$/.test(page) ? Number(page) : 1;
  const start = (pageNum - 1) * 12;
  const courseId = typeof course === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(course) ? course : undefined;
  const editId = typeof edit === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(edit) ? edit : undefined;
  const publishedCourses = client.from("courses").select("id,title,description,cover_path,grade_id,track,status", { count: "exact" }).eq("track", activeTrack);
  const [grades, subjects, teachers, requests, courses, archived, editCourseData] = await Promise.all([
    showCourses ? client.from("grades").select("id,name").order("stage_id").order("position") : null,
    showCourses ? client.from("subjects").select("id,name").order("name") : null,
    showCourses ? client.from("teacher_profiles").select("user_id,full_name").order("full_name") : null,
    showEnrollments ? client.from("course_enrollments")
      .select("course_id, requester_id, student_id, learner_name, student:profiles!course_enrollments_student_id_fkey(display_name)", { count: "exact" })
      .eq("status", "pending").order("created_at").order("course_id").order("requester_id").order("student_id").range(start, start + 11) : null,
    showCourses ? (courseId ? publishedCourses.eq("id", courseId) : publishedCourses).eq("status", "published").order("title").order("id").range(start, start + 11) : null,
    showArchive || showReview ? client.from("courses").select("id,title,description,track", { count: "exact" }).eq("status", showReview ? "review" : "archived").order("title").order("id").range(start, start + 11) : null,
    editId ? client.from("courses").select("id,title,description,cover_path,grade_id,subject_id,track").eq("id", editId).maybeSingle() : null,
  ]);
  const pageCourses = courses?.data ?? [];
  const list = courses ?? requests ?? archived;
  const hasNext = start + 12 < (list?.count ?? 0);
  const base = showCourses ? "track=" + activeTrack + (courseId ? "&course=" + courseId : "")
    : showReview ? "tab=review" : showArchive ? "tab=archived" : "tab=enrollments";
  return (
    <main className="dashboard-width space-y-7 pt-5 pb-10" id="main-content">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">إدارة المقررات</h1>
        <div className="flex items-center gap-2">
          {showCourses && (
            <Dialog key={published ?? "publish"} defaultOpen={notice === "publish-failed"}>
              <DialogTrigger asChild>
                <Button type="button" className="ms-auto min-h-11">إسناد مسودة مقرر</Button>
              </DialogTrigger>
              <DialogContent dir="rtl" className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:p-6">
                <DialogHeader className="pe-12 text-start">
                  <DialogTitle>إسناد مسودة مقرر</DialogTitle>
                  <DialogDescription>اختار مدرس المادة لإعداد الدروس وإرسالها للمراجعة قبل النشر.</DialogDescription>
                </DialogHeader>
                {notice === "publish-failed" && <p role="alert" className="text-sm text-destructive">تعذّر إسناد المسودة. تأكد من تخصص المدرس.. راجع البيانات وحاول مرة تانية.</p>}
                <form action={assignDraft} encType="multipart/form-data" className="grid gap-4">
                  <label className="grid gap-2 text-sm font-semibold">اسم المقرر<input name="title" className="field" minLength={3} maxLength={160} required /></label>
                  <label className="grid gap-2 text-sm font-semibold">الوصف<textarea name="description" className="field min-h-24 py-2" maxLength={3000} /></label>
                  <label className="grid gap-2">المدرس
                    <select className="field" name="teacher" required defaultValue="">
                      <option value="" disabled>اختر المدرس</option>
                      {teachers?.data?.map(t => <option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}
                    </select>
                  </label>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="publish-course-grade">الصف</label>
                    <select id="publish-course-grade" name="grade" className="field" required defaultValue="">
                      <option value="" disabled>اختر الصف</option>
                      {grades?.data?.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
                    </select>
                  </div>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="publish-course-subject">المادة</label>
                    <select id="publish-course-subject" name="subject" className="field" required defaultValue="">
                      <option value="" disabled>اختر المادة</option>
                      {subjects?.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                    </select>
                  </div>
                  <div className="grid gap-2 text-sm font-semibold">
                    <label htmlFor="publish-course-track">المسار</label>
                    <select id="publish-course-track" name="track" className="field" defaultValue={activeTrack}>
                      <option value="arabic">عربي</option>
                      <option value="languages">لغات</option>
                    </select>
                  </div>
                  <AuthSubmit>إسناد المسودة</AuthSubmit>
                </form>
              </DialogContent>
            </Dialog>
          )}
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
      <nav aria-label="أقسام المقررات" className="flex gap-2 overflow-x-auto border-b">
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
      </nav>
      {notice && notice !== "publish-failed" && <p role="status" className="rounded-lg bg-accent p-3">
        {notice === "assigned" ? "تم إسناد المسودة." : notice === "reviewed" ? "تمت مراجعة الطلب." :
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
          <nav aria-label="مسارات المقررات المنشورة" className="flex gap-2 border-b">
            {([{ value: "arabic", label: "عربي" }, { value: "languages", label: "لغات" }] as const).map(({ value, label }) => (
              <Link key={value} href={`/admin/catalog?track=${value}`} aria-current={activeTrack === value ? "page" : undefined}
                className={cn("inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold",
                  activeTrack === value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:bg-accent")}>
                {label}
              </Link>
            ))}
          </nav>
          {courses?.error ? <p role="alert">تعذّر تحميل المقررات المنشورة.</p> : courses?.data?.length ? (
            <>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {pageCourses.map((course) => (
                  <li key={course.id}>
                    <PublishedCourseCard course={course} grade={grades?.data?.find(({ id }) => id === course.grade_id)?.name} cover={course.cover_path ?? undefined} headingLevel={3}
                      actions={
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/admin/catalog?track=${activeTrack}&page=${pageNum}&edit=${course.id}`}
                            className="inline-flex min-h-11 items-center rounded-lg border px-3 py-2" aria-label={`تعديل ${course.title}`}>تعديل
                          </Link>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button type="button" variant="outline" className="min-h-11 px-3" aria-label={`أرشفة ${course.title}`}>أرشفة</Button>
                            </DialogTrigger>
                            <DialogContent dir="rtl">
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
                            <DialogContent dir="rtl" className="sm:p-6">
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
                      } />
                  </li>
                ))}
              </ul>

            </>
          ) : <p className="text-muted-foreground">مفيش مقررات منشورة في المسار ده حاليًا.</p>}
        </section>
      }
      {showReview && <EditionWorkspace admin />}
      {showReview && (
        <section className="space-y-3" aria-labelledby="review-title">
          <h2 id="review-title" className="text-lg font-bold">المقررات قيد المراجعة حسب حالة الفهرس</h2>
          {archived?.error ? <p role="alert">تعذّر تحميل قائمة المراجعة. أعد المحاولة.</p> :
            archived?.data?.length ? archived.data.map(item => (
              <article className="soft-card break-words p-4" key={item.id}>
                <h3 className="font-bold">{item.title} · {item.track === "languages" ? "لغات" : "عربي"}</h3>
                <p>{item.description}</p>
              </article>
            )) : <p>لا توجد مقررات قيد المراجعة في هذه الصفحة.</p>}
        </section>
      )}
      {showArchive && (
        <section className="space-y-3" aria-labelledby="archived-courses-title">
          <h2 id="archived-courses-title" className="text-lg font-bold">مقررات مؤرشفة</h2>
          {archived?.error ? <p role="alert">تعذّر تحميل المقررات المؤرشفة.</p> : archived?.data?.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {archived.data.map((course) => (
                <li key={course.id} className="soft-card space-y-2 p-4">
                  <h3 className="font-semibold">{course.title}</h3>
                  <p className="text-sm text-muted-foreground">{course.track === "languages" ? "لغات" : "عربي"}</p>
                  {course.description && <p className="whitespace-pre-line break-words text-sm">{course.description}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="text-muted-foreground">مفيش مقررات مؤرشفة حاليًا.</p>}
        </section>
      )}
      {showEnrollments && (
        <section id="enrollment-requests" className="space-y-3" aria-labelledby="enrollment-requests-title">
          <h2 id="enrollment-requests-title" className="text-lg font-bold">طلبات الالتحاق قيد المراجعة</h2>
          {requests?.error ? <p role="alert">تعذّر تحميل طلبات الالتحاق.</p> : requests?.data?.length ? requests.data.map((request) => {
            const student = Array.isArray(request.student) ? request.student[0] : request.student;
            const learnerName = student?.display_name ?? request.learner_name;
            const legacyNoticeId = `legacy-identity-${request.course_id}-${request.requester_id}`;
            return (
              <article key={`${request.course_id}-${request.requester_id}`} className="soft-card flex flex-wrap items-center justify-between gap-3 p-4">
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
              </article>
            );
          }) : <p className="text-muted-foreground">مفيش طلبات قيد المراجعة.</p>}
        </section>
      )}
      {(pageNum > 1 || hasNext) && <nav aria-label="صفحات القائمة" className="flex gap-3">
        {pageNum > 1 && <Link className="rounded-lg border px-4 py-3" href={'/admin/catalog?' + base + '&page=' + (pageNum - 1)}>السابق</Link>}
        {hasNext && <Link className="rounded-lg border px-4 py-3" href={'/admin/catalog?' + base + '&page=' + (pageNum + 1)}>التالي</Link>}
      </nav>}
    </main>
  );
}
