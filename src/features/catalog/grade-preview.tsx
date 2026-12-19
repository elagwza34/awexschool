import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isPreviewFixtureEnvironment } from "@/config/environment";
import { PageIntro } from "@/shared/components/shared";
import { gradeExercise } from "./grade-practice";
import { grades, stages, subjects } from "./mock-data";
import type { CatalogSearchParams } from "./query";
import type { CourseTrack } from "./types";

export function previewEnabled(query: CatalogSearchParams) {
  return query.demo === "1" && (process.env.NODE_ENV === "development" || isPreviewFixtureEnvironment());
}

export const previewHierarchy = {
  state: "ready",
  data: {
    stages,
    grades: grades.map(grade => ({ ...grade, stage_id: grade.stageId, image_path: null })),
    subjects: subjects.map(subject => ({ ...subject, image_path: null })),
  },
} as const;

export function PreviewGrades({ current, track }: { current: string; track: CourseTrack }) {
  return <details className="soft-card mb-5 p-4">
    <summary className="cursor-pointer font-semibold">محتوى تجريبي · تغيير الصف الدراسي</summary>
    <nav aria-label="صفوف التجربة" className="mt-3 grid gap-2 sm:grid-cols-3">
      {grades.map(grade => <Link key={grade.id} href={`/grades/${grade.id}?demo=1&track=${track}`}
        aria-current={current === grade.id ? "page" : undefined}
        className="rounded-lg border p-3 aria-current:bg-accent">{grade.name}</Link>)}
    </nav>
  </details>;
}

export function PreviewSubject({ subjectId, gradeId, track }: {
  subjectId: string; gradeId: string; track: CourseTrack;
}) {
  const grade = grades.find(item => item.id === gradeId);
  const subject = subjects.find(item => item.id === subjectId);
  if (!grade || !subject) notFound();
  const exercise = gradeExercise(grade.id, subject.id);
  if (!exercise) notFound();
  return <div className="container-shell py-8">
    <Link className="mb-4 inline-flex min-h-11 items-center text-primary underline"
      href={`/grades/${grade.id}?demo=1&track=${track}`}>العودة لمواد {grade.name}</Link>
    <PageIntro eyebrow="محتوى تجريبي" title={subject.name}
      description={`${grade.name} · ${track === "languages" ? "لغات" : "عربي"}`} />
    <section className="soft-card max-w-2xl space-y-5 p-5 sm:p-8">
      <h2 className="font-bold text-primary">جرّب بنفسك</h2>
      <p dir="auto" className="text-xl leading-relaxed">{exercise[0]}</p>
      <details className="rounded-lg bg-accent p-4">
        <summary className="cursor-pointer font-bold text-primary">اعرض الإجابة</summary>
        <p dir="auto" className="mt-3">{exercise[1]}</p>
      </details>
    </section>
  </div>;
}
