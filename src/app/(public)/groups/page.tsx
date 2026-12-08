import Link from "next/link";
import { PageIntro } from "@/shared/components/shared";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { listEducationHierarchy } from "@/features/catalog/live-catalog";
import { PublicGroupFilterForm } from "@/features/catalog/public-group-filter-form";
import { loadPublicGroups, publicGroupWeekdays, type PublicGroupFilters } from "@/features/catalog/public-groups-data";
import { courseTrackLabels } from "@/features/catalog/types";
import { Button } from "@/shared/components/ui/button";
import { requestGroupSeat } from "@/features/enrollments/live-group-seat-actions";
import { loadGroupSeats } from "@/features/enrollments/live-group-seats";
import { formatGroupFee } from "@/features/enrollments/registration";

export const metadata = { title: "المجموعات الدراسية" };

const seatMessages = new Map([
  ["reserved", "تم حجز مقعدك. طلب الانضمام بانتظار مراجعة الإدارة."],
  ["member", "أنت عضو بالفعل في المجموعة."],
  ["full", "المجموعة مكتملة حاليًا."],
  ["unavailable", "تعذّر حجز المقعد. تأكد من تسجيل الدخول بحساب طالب نشط."],
]);

export default async function GroupsPage({ searchParams }: { searchParams: Promise<PublicGroupFilters & { seat?: string }> }) {
  const [query, hierarchy, client, account] = await Promise.all([searchParams, listEducationHierarchy(), sessionClient(), getAccount()]);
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
  const seats = await loadGroupSeats(client, groups.map(({ id }) => id));
  const seatMessage = query.seat ? seatMessages.get(query.seat) : undefined;
  const filtered = Object.values(filters).some(Boolean);
  return <div className="container-shell py-8">
    <PageIntro title="المجموعات الدراسية" />
    {seatMessage && <p role="status" className="soft-card mb-4 p-4">{seatMessage}</p>}
    {hierarchy.state === "ready" && <PublicGroupFilterForm key={JSON.stringify(filters)} {...options} filters={filters} />}
    {hierarchy.state === "error" && result.state === "ready" && <p role="alert" className="mb-4 text-sm text-destructive">تعذّر تحميل خيارات التصفية.</p>}
    {result.state === "error" && <p role="alert" className="soft-card mb-4 p-5 text-destructive">تعذّر تحميل المجموعات حاليًا.</p>}
    {groups.length > 0 && seats.size === 0 && <p role="alert" className="mb-4 text-sm text-destructive">تعذّر تحميل المقاعد المتاحة حاليًا.</p>}
    {groups.length ? <ul className="grid gap-4 md:grid-cols-3">{groups.map((group) => {
      const seat = seats.get(group.id);
      return (
      <li key={group.id} className="soft-card space-y-2 p-5">
        <h2 className="font-bold">{group.name}</h2>
        <p className="text-sm text-muted-foreground">
          {[group.courses.grades.stages?.name, group.courses.grades.name, group.courses.subjects?.name, courseTrackLabels[group.courses.track]].filter(Boolean).join(" · ")}
        </p>
        <p className="text-sm text-muted-foreground">{publicGroupWeekdays[group.weekday - 1]} · <bdi>{group.starts_at_local.slice(0, 5)} · {group.timezone}</bdi></p>
        {seat && <p className="text-sm">المقاعد المتاحة: {seat.seats_left} · الاشتراك: {formatGroupFee(seat.fee_minor)}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/courses/${group.course_id}`} className="inline-flex min-h-11 items-center text-primary underline">عرض المقرر</Link>
          {seat?.viewer_status === "member" ? <span>عضويتك مفعّلة</span>
            : seat?.viewer_status === "reserved" ? <span>مقعدك محجوز · بانتظار المراجعة</span>
            : seat?.seats_left ? account?.roles.includes("student") ? (
              <form action={requestGroupSeat.bind(null, group.id)}>
                {Object.entries(filters).map(([key, value]) => value && <input type="hidden" key={key} name={key} value={value} />)}
                <Button type="submit">طلب الانضمام</Button>
              </form>
            ) : !account && <Button asChild><Link href="/login?next=%2Fgroups">سجّل دخولك للانضمام</Link></Button>
              : seat && <span>المجموعة مكتملة</span>}
        </div>
      </li>
    ); })}</ul> : result.state === "ready" && <p className="soft-card p-5">{filtered ? "لا توجد مجموعات مطابقة للفلاتر الحالية." : "لا توجد مجموعات منشورة حاليًا."}</p>}
  </div>;
}
