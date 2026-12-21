import { fitsGrade } from "@/features/structure/subject-catalog";
import { previewEnabled, previewHierarchy, PreviewSubject } from "@/features/catalog/grade-preview";
import { notFound } from "next/navigation";
import { listEducationHierarchy, listPublicTeacherCards, listPublishedCourses, teacherPresentation } from "@/features/catalog/live-catalog";
import { subjectPresentation } from "@/features/catalog/catalog-presentation";
import NextImage from "next/image";
import { stageImageUrl } from "@/features/catalog/stage-image";
import { filterPublishedCatalog } from "@/features/catalog/catalog-data";
import { LiveCatalogCourseCard } from "@/features/catalog/live-catalog-card";
import { Breadcrumbs, PageIntro, SectionHeading } from "@/shared/components/shared";
import { TeacherCard } from "@/shared/components/catalog-cards";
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
        <section className="mb-7">
          <SectionHeading
            title="مدرسو المادة"
            description="المادة ممكن يدرّسها أكثر من مدرس، وكل مدرس مرتبط بمادة واحدة."
          />
          <div role="region" aria-label="بطاقات مدرسو المادة" className="flex gap-3 overflow-x-auto p-1 max-sm:[&>a]:w-4/5 max-sm:[&>a]:shrink-0 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
            {teachers.map((teacher) => (
              <TeacherCard key={teacher.id} teacher={teacher} />
            ))}
          </div>
        </section>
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
