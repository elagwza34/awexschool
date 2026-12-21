import { fitsGrade } from "@/features/structure/subject-catalog";
import { previewEnabled, previewHierarchy, PreviewSubject } from "@/features/catalog/grade-preview";
import { notFound } from "next/navigation";
import { listEducationHierarchy, listPublicTeacherCards, listPublishedCourses, teacherPresentation } from "@/features/catalog/live-catalog";
import { subjectPresentation } from "@/features/catalog/catalog-presentation";
import NextImage from "next/image";
import { stageImageUrl } from "@/features/catalog/stage-image";
import { filterPublishedCatalog } from "@/features/catalog/catalog-data";
import { LiveCatalogCourseCard } from "@/features/catalog/live-catalog-card";
import { Breadcrumbs, PageIntro } from "@/shared/components/shared";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { TeacherAvatar } from "@/shared/components/teacher-avatar";
import { SubjectTeacherCarousel } from "@/features/catalog/subject-teacher-carousel";
import { CatalogBrowser } from "@/features/catalog/catalog-browser";
import {
  parseCatalogQuery,
  type CatalogSearchParams,
} from "@/features/catalog/query";

export async function generateMetadata({
  params,
  searchParams,
}: {
  searchParams: Promise<CatalogSearchParams>;
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = await params;
  const hierarchy = previewEnabled(await searchParams) ? previewHierarchy : await listEducationHierarchy();
  if (hierarchy.state === "error") return { title: "المواد التعليمية" };
  return {
    title: hierarchy.data.subjects.find((s) => s.id === subjectId)?.name ?? "مادة غير موجودة",
  };
}
export default async function SubjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ subjectId: string }>;
  searchParams: Promise<CatalogSearchParams>;
}) {
  const { subjectId } = await params;
  const query = await searchParams;
  const { grade, q, track } = parseCatalogQuery(query);
  if (previewEnabled(query)) return <PreviewSubject gradeId={grade} subjectId={subjectId} track={track ?? "arabic"} />;
  const [hierarchy, catalog, directory] = await Promise.all([listEducationHierarchy(), listPublishedCourses(), listPublicTeacherCards()]);
  if (hierarchy.state === "error") return <div className="container-shell py-8">
    <PageIntro title="المواد التعليمية" />
    <p role="alert" className="soft-card p-4">تعذّر تحميل المواد حاليًا.</p>
  </div>;
  const { grades: allGrades, subjects } = hierarchy.data;
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) notFound();
  const grades=allGrades.filter(g=>subject.category==="custom"||fitsGrade(subject,g.id,track));
  if (grade && !grades.some(g=>g.id===grade)) notFound();
  const teachers = directory.state === "ready" ? directory.data.filter(({ subject_id }) => subject_id === subject.id).map(teacherPresentation) : [];
  const results = catalog.state === "ready" ? filterPublishedCatalog(catalog.data, { q, grade, track, subject: subject.id }) : [];
  return (
    <div className="container-shell py-6 md:py-8">
      <Breadcrumbs
        items={[
          { label: "المواد", href: "/subjects" },
          { label: subject.name },
        ]}
      />
      <PageIntro title={subject.name} description={subjectPresentation(subject).description} />
      {stageImageUrl(subject.image_path) && (
        <NextImage unoptimized width={1280} height={256}
          src={stageImageUrl(subject.image_path)!}
          alt=""
          className="mb-7 h-48 w-full rounded-xl border object-cover sm:h-64"
        />
      )}
      {directory.state === "error" && <p role="alert" className="soft-card mb-5 p-4">تعذّر تحميل مدرسِي المادة حاليًا.</p>}
      {directory.state === "ready" && !teachers.length && <p className="soft-card mb-5 p-4">لا يوجد مدرسون مرتبطون بهذه المادة حاليًا.</p>}
      {teachers.length > 0 && (
        <SubjectTeacherCarousel>
          {teachers.map(teacher => (
            <Link key={teacher.id} href={routes.teacher(teacher.id)}
              className="flex w-36 shrink-0 snap-start flex-col items-center gap-2 rounded-xl p-2 text-center text-sm font-semibold hover:bg-secondary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary">
              <TeacherAvatar portraitPath={teacher.portraitPath} fallback={teacher.initials} className="size-16 ring-1 ring-border" />
              <span className="line-clamp-2 break-words">أ. {teacher.name}</span>
            </Link>
          ))}
        </SubjectTeacherCarousel>
      )}
      <CatalogBrowser
        key={`${grade}-${q}-${track}`}
        resultCount={results.length}
        grades={grades}
        subjects={subjects}
        unavailable={catalog.state === "error"}
        fixedSubject={subject.id}
        fixedTrack={track}
        initialGrade={grade}
        initialQuery={q}
      >
        {results.map((course) => <LiveCatalogCourseCard key={course.id} course={course} />)}
      </CatalogBrowser>
    </div>
  );
}
