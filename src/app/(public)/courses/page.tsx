import { fitsGrade } from "@/features/structure/subject-catalog";
import { Suspense } from "react";
import { Breadcrumbs, PageIntro } from "@/shared/components/shared";
import LoadingState from "@/shared/components/loading-state";
import { PublishedCourseCard } from "@/shared/components/published-course-card";
import { listCatalogOptions, listPublishedCourses } from "@/features/catalog/live-catalog";
import { filterPublishedCatalog } from "@/features/catalog/catalog-data";
import { catalogPage, parseCatalogQuery } from "@/features/catalog/query";
import Link from "next/link";
import { Button } from "@/shared/components/ui/button";

export const metadata = { title: "المقررات" };

const PAGE_SIZE = 12;

type CoursesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function CoursesPage(props: CoursesPageProps) {
  return <Suspense fallback={<LoadingState />}><CoursesContent {...props} /></Suspense>;
}

async function CoursesContent({ searchParams }: CoursesPageProps) {
  const [query, coursesResult, optionsResult] = await Promise.all([searchParams, listPublishedCourses(), listCatalogOptions()]);
  const options = optionsResult.state === "ready" ? optionsResult.data : { grades: [], subjects: [] };
  const courses = coursesResult.state === "ready" ? coursesResult.data : [];
  const unavailable = coursesResult.state === "error" || optionsResult.state === "error";
  const canShowEmpty = coursesResult.state === "ready" && optionsResult.state === "ready";
  const filters = parseCatalogQuery(query);
  const { q, grade, subject, track } = filters;
  const enrollmentUnavailable = query.enrollment === "unavailable";
  const visible = filterPublishedCatalog(courses, filters);

  const page = catalogPage(query.page, visible.length, PAGE_SIZE);
  const start = (page - 1) * PAGE_SIZE;
  const pageCourses = visible.slice(start, start + PAGE_SIZE);
  const hasNext = start + PAGE_SIZE < visible.length;
  const hasPrev = page > 1;

  return <div className="container-shell py-8">
    <Breadcrumbs items={[{ label: "المقررات" }]} />
    <PageIntro title="المقررات الدراسية" description="تصفّح المقررات المنشورة وسجّل طلب التحاقك." />
    {(unavailable || enrollmentUnavailable) && <div role="alert" className="soft-card mb-5 grid gap-2 p-5 text-destructive">
      {enrollmentUnavailable && <p>تعذّر إرسال طلب الالتحاق حاليًا. حاول مرة أخرى.</p>}
      {unavailable && <p>تعذّر تحميل بيانات المقررات حاليًا.</p>}
    </div>}
    <form action="/courses" method="get" className="soft-card mb-5 grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
      <label className="grid min-w-0 gap-2 text-sm font-semibold">ابحث عن مقرر
        <input className="field" name="q" defaultValue={q} maxLength={120} type="search" />
      </label>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">الصف
        <select className="field" name="grade" defaultValue={grade ?? ""}>
          <option value="">كل الصفوف</option>
          {options.grades.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">المادة
        <select className="field" name="subject" defaultValue={subject ?? ""}>
          <option value="">كل المواد</option>
          {options.subjects.filter(s=>!grade||s.category==="custom"||fitsGrade(s,grade,track)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">المسار
        <select className="field" name="track" defaultValue={track ?? ""}>
          <option value="">كل المسارات</option>
          <option value="arabic">عربي</option>
          <option value="languages">لغات</option>
        </select>
      </label>
      <button className="min-h-11 rounded-lg bg-primary px-5 font-semibold text-primary-foreground">بحث</button>
    </form>
    {visible.length ? <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {pageCourses.map((course) => <li key={course.id}>
          <PublishedCourseCard course={course} grade={options.grades.find((item) => item.id === course.grade_id)?.name} cover={course.cover_path ?? undefined} />
        </li>)}
      </ul>
      <div className="mt-6 flex items-center justify-between gap-3">
        {hasPrev && <Link href={`/courses?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)), page: String(page - 1) }).toString()}`}>
          <Button variant="outline">السابق</Button>
        </Link>}
        {hasNext && <Link href={`/courses?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)), page: String(page + 1) }).toString()}`}>
          <Button>التالي</Button>
        </Link>}
      </div>
    </> : canShowEmpty && <p className="soft-card p-5 text-muted-foreground">{courses.length ? "مفيش مقررات تطابق البحث." : "لا توجد مقررات منشورة حاليًا."}</p>}
  </div>;
}
