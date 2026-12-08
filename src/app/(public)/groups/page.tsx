import Link from "next/link";
import { PageIntro } from "@/shared/components/shared";
import { sessionClient } from "@/lib/supabase/server";
import { listEducationHierarchy } from "@/features/catalog/live-catalog";
import { PublicGroupFilterForm } from "@/features/catalog/public-group-filter-form";
import { loadPublicGroups, publicGroupWeekdays, type PublicGroupFilters } from "@/features/catalog/public-groups-data";
import { courseTrackLabels } from "@/features/catalog/types";

export const metadata = { title: "المجموعات الدراسية" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<PublicGroupFilters> }) {
  const [query, hierarchy, client] = await Promise.all([searchParams, listEducationHierarchy(), sessionClient()]);
  const options = hierarchy.state === "ready" ? hierarchy.data : { stages: [], grades: [], subjects: [] };
  const stage = options.stages.find(({ id }) => id === query.stage)?.id;
  const filters: PublicGroupFilters = {
    stage,
    grade: options.grades.find(({ id, stage_id }) => id === query.grade && (!stage || stage_id === stage))?.id,
    subject: options.subjects.find(({ id }) => id === query.subject)?.id,
    track: query.track === "arabic" || query.track === "languages" ? query.track : undefined,
    day: typeof query.day === "string" && /^[1-7]$/.test(query.day) ? query.day : undefined,
  };
  const result = await loadPublicGroups(client, filters);
  const groups = result.state === "ready" ? result.data : [];
  const filtered = Object.values(filters).some(Boolean);
  return <div className="container-shell py-8">
    <PageIntro title="المجموعات الدراسية" />
    {hierarchy.state === "ready" && <PublicGroupFilterForm key={JSON.stringify(filters)} {...options} filters={filters} />}
    {hierarchy.state === "error" && result.state === "ready" && <p role="alert" className="mb-4 text-sm text-destructive">تعذّر تحميل خيارات التصفية.</p>}
    {result.state === "error" && <p role="alert" className="soft-card mb-4 p-5 text-destructive">تعذّر تحميل المجموعات حاليًا.</p>}
    {groups.length ? <ul className="grid gap-4 md:grid-cols-3">{groups.map((group) => (
      <li key={group.id} className="soft-card space-y-2 p-5">
        <h2 className="font-bold">{group.name}</h2>
        <p className="text-sm text-muted-foreground">
          {[group.courses.grades.stages?.name, group.courses.grades.name, group.courses.subjects?.name, courseTrackLabels[group.courses.track]].filter(Boolean).join(" · ")}
        </p>
        <p className="text-sm text-muted-foreground">{publicGroupWeekdays[group.weekday - 1]} · <bdi>{group.starts_at_local.slice(0, 5)} · {group.timezone}</bdi></p>
        <Link href={`/courses/${group.course_id}`} className="inline-flex min-h-11 items-center text-primary underline">عرض المقرر</Link>
      </li>
    ))}</ul> : result.state === "ready" && <p className="soft-card p-5">{filtered ? "لا توجد مجموعات مطابقة للفلاتر الحالية." : "لا توجد مجموعات منشورة حاليًا."}</p>}
  </div>;
}
