import { fitsGrade } from "@/features/structure/subject-catalog";
import { notFound } from "next/navigation";
import { listEducationHierarchy, listPublishedCourses } from "@/features/catalog/live-catalog";
import { subjectPresentation } from "@/features/catalog/catalog-presentation";
import { PreviewGrades, previewEnabled, previewHierarchy } from "@/features/catalog/grade-preview";
import { parseCatalogQuery, type CatalogSearchParams } from "@/features/catalog/query";
import NextImage from "next/image";
import { stageImageUrl } from "@/features/catalog/stage-image";
import {
  Breadcrumbs,
  EmptyState,
  PageIntro,
} from "@/shared/components/shared";
import { SubjectCard } from "@/shared/components/catalog-cards";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";

const tracks = [
  { id: "arabic", label: "عربي" },
  { id: "languages", label: "لغات" },
] as const;

type Props = { params: Promise<{ gradeId: string }>; searchParams: Promise<CatalogSearchParams> };

export async function generateMetadata({ params, searchParams }: Props) {
  const { gradeId } = await params;
  const hierarchy = previewEnabled(await searchParams) ? previewHierarchy : await listEducationHierarchy();
  if (hierarchy.state === "error") return { title: "الصفوف الدراسية" };
  return { title: hierarchy.data.grades.find(g => g.id === gradeId)?.name ?? "صف غير موجود" };
}

export default async function GradePage({ params, searchParams }: Props) {
  const { gradeId } = await params;
  const query = await searchParams;
  const demo = previewEnabled(query);
  const track = parseCatalogQuery(query).track ?? "arabic";
  const [hierarchy, catalog] = await Promise.all([
    demo ? previewHierarchy : listEducationHierarchy(),
    demo ? null : listPublishedCourses(),
  ]);
  if (hierarchy.state === "error") return <div className="container-shell py-8">
    <PageIntro title="الصفوف الدراسية" />
    <p role="alert" className="soft-card p-4">تعذّر تحميل الصفوف حاليًا.</p>
  </div>;
  const { stages, grades, subjects } = hierarchy.data;
  const grade = grades.find((g) => g.id === gradeId);
  if (!grade) notFound();
  const stage = stages.find((s) => s.id === grade.stage_id)!;
  const available = (catalog?.state === "ready" ? catalog.data : []).filter((c) => c.grade_id === gradeId);
  return (
    <div className="container-shell py-6 md:py-8">
      <Breadcrumbs
        items={[
          { label: "المراحل", href: "/stages" },
          { label: stage.name, href: `/stages/${stage.id}` },
          { label: grade.name },
        ]}
      />
      <PageIntro
        eyebrow="سنة جديدة، أفكار جديدة"
        title={grade.name}
        description="اختار مسار الدراسة، وبعدها افتح المادة اللي عايز تذاكرها."
      />
      {stageImageUrl(grade.image_path) && (
        <NextImage unoptimized width={1280} height={256}
          src={stageImageUrl(grade.image_path)!}
          alt=""
          className="mb-8 h-48 w-full rounded-xl border object-cover sm:h-64"
        />
      )}
      <Tabs key={grade.id + track} dir="rtl" defaultValue={track} className="gap-5">
        <TabsList aria-label="مسار الدراسة" className="w-full justify-start sm:w-fit">
          {tracks.map(({ id, label }) => (
            <TabsTrigger value={id} key={id} className="min-w-24 px-5">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tracks.map(({ id, label }) => {
          const trackCourses = available.filter((course) => (course.track ?? "arabic") === id);
          const offeredSubjects = demo ? subjects : subjects.filter((subject) =>
            ("category" in subject && subject.category !== "custom") ? fitsGrade(subject, gradeId, id) : trackCourses.some((course) => course.subject_id === subject.id),
          );
          return (
            <TabsContent value={id} key={id}>
              {demo && <PreviewGrades current={grade.id} track={id} />}
              {catalog?.state === "error" ? <p role="alert" className="soft-card p-4">تعذّر تحميل مواد الصف حاليًا.</p> : offeredSubjects.length ? (
                <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {offeredSubjects.map(subject => (
                    <SubjectCard
                      key={subject.id}
                      subject={subjectPresentation(subject)}
                      image={stageImageUrl(subject.image_path) ?? undefined}
                      href={`/subjects/${subject.id}?grade=${grade.id}&track=${id}${demo ? "&demo=1" : ""}`}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={`مواد مسار ${label} غير متاحة لهذا الصف حاليًا`}
                  description="تقدر تستكشف المسار التاني أو تختار صف دراسي تاني."
                />
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
