"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, GraduationCap } from "lucide-react";
import { Badge } from "@/shared/components/shared";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui/dialog";
import { cn } from "@/shared/utils/class-names";
import {
  calendarDateLabel,
  calendarEventLanes,
  calendarMinutes,
  calendarReferenceDate,
  calendarTime,
  calendarWeekStart,
  shiftCalendarDate,
  type CalendarLesson,
} from "./calendar-data";
import { TeacherAvatar } from "@/shared/components/teacher-avatar";

type Role =
  | "student"
  | "parent"
  | "teacher"
  | "admin"
  | "owner"
  | "manager"
  | "support"
  | "customer_service";

export type WeekLesson = Omit<CalendarLesson, "provider" | "status"> & {
  status?: "scheduled" | "cancelled" | "completed";
};

// The server-rendered date must not accept an edit before React can apply it.
const subscribeToHydration = () => () => {};
const browserReady = () => true;
const serverReady = () => false;

export function RoleWeekCalendar({
  role = "student",
  lessons = [],
  studentId = "youssef",
  studentIds,
  teacherId = "ahmed-hassan",
  date: initialDate,
  onDateChange,
  today = calendarReferenceDate,
  preFiltered = false,
}: {
  role?: Role;
  lessons?: WeekLesson[];
  onDateChange?: (date: string) => void;
  studentId?: string;
  studentIds?: string[];
  teacherId?: string;
  date?: string;
  today?: string;
  preFiltered?: boolean;
}) {
  const ready = useSyncExternalStore(subscribeToHydration, browserReady, serverReady);
  const [view, setView] = useState<"week" | "day">("week");
  const [localDate, setLocalDate] = useState(initialDate ?? today);
  const date = onDateChange ? initialDate ?? today : localDate;
  const setDate = onDateChange ?? setLocalDate;
  const [courseId, setCourseId] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");

  const isAdmin = role === "admin" || role === "owner";
  const isTeacher = role === "teacher";
  const isLearner = role === "student" || role === "parent";
  const resolvedStudentIds = studentIds
    ? [...new Set(studentIds)]
    : studentId
      ? [studentId]
      : [];

  const filtered = preFiltered
    ? lessons
    : lessons.filter((lesson) => {
        if (isAdmin) return true;
        if (isTeacher) return lesson.teacherId === teacherId;
        if (isLearner) {
          return (
            lesson.studentIds?.some((sid) => resolvedStudentIds.includes(sid)) ??
            false
          );
        }
        return true;
      });

  const byStatus = statusFilter
    ? filtered.filter((l) => (l.status ?? "scheduled") === statusFilter)
    : filtered;
  const byCourse = courseId
    ? byStatus.filter((l) => l.courseId === courseId)
    : byStatus;

  const start = view === "week" ? calendarWeekStart(date) : date;
  const days = Array.from(
    { length: view === "week" ? 7 : 1 },
    (_, i) => shiftCalendarDate(start, i),
  );
  const visible = byCourse.filter((lesson) => days.includes(lesson.date));
  const firstHour = Math.min(
    14,
    ...visible.map((l) => Math.floor(calendarMinutes(l.time) / 60)),
  );
  const lastHour = Math.max(
    21,
    ...visible.map((l) => Math.ceil((calendarMinutes(l.time) + l.duration) / 60)),
  );
  const hours = Array.from(
    { length: lastHour - firstHour },
    (_, i) => firstHour + i,
  );
  const height = hours.length * 72;

  const title =
    view === "week"
      ? `${calendarDateLabel(days[0])} — ${calendarDateLabel(days[6], { day: "numeric", month: "long", year: "numeric" })}`
      : calendarDateLabel(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const calendarCourses = [...new Set([...filtered.map((l) => l.courseId), courseId].filter(Boolean))].map((cid) => ({ courseId: cid }));
  const selected = visible.find((l) => l.id === selectedId) ?? null;

  return (
    <section className="soft-card min-w-0 overflow-hidden" aria-label="تقويم الحصص الأسبوعي" dir="rtl">
      <div className="border-b p-4 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CalendarDays aria-hidden="true" className="size-5 text-primary" />
              كالندر الحصص الأسبوعي
            </h2>
            <p className="mt-2 text-xs text-muted-foreground">{title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" aria-label={view === "week" ? "الأسبوع التالي" : "اليوم التالي"} onClick={() => setDate(shiftCalendarDate(date, view === "week" ? 7 : 1))}>
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button variant="outline" onClick={() => setDate(today)}>اليوم</Button>
            <Button variant="outline" size="icon" aria-label={view === "week" ? "الأسبوع السابق" : "اليوم السابق"} onClick={() => setDate(shiftCalendarDate(date, view === "week" ? -7 : -1))}>
              <ChevronLeft aria-hidden="true" />
            </Button>
            <ScrollableTabs as="div" className="w-fit rounded-xl border p-1" role="group" aria-label="طريقة عرض الكالندر">
              <Button variant={view === "week" ? "default" : "ghost"} size="sm" aria-pressed={view === "week"} onClick={() => setView("week")}>أسبوع</Button>
              <Button variant={view === "day" ? "default" : "ghost"} size="sm" aria-pressed={view === "day"} onClick={() => setView("day")}>يوم</Button>
            </ScrollableTabs>
          </div>
        </div>
        <div className="mt-4 grid items-end gap-3 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[1fr_1fr_1fr_auto]">
          <div>
            <label htmlFor="schedule-calendar-date" className="mb-2 block text-xs font-bold">انتقل إلى تاريخ</label>
            <input id="schedule-calendar-date" disabled={!ready} type="date" className="field text-sm" value={date} dir="ltr" onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setDate(e.target.value); }} />
          </div>
          <ResponsiveFilters values={{courseId,statusFilter}} apply={v=>{if(v.courseId!==undefined)setCourseId(v.courseId);if(v.statusFilter!==undefined)setStatusFilter(v.statusFilter);}}>{(draft,update)=><><div>
            <label htmlFor="schedule-calendar-course" className="mb-2 block text-xs font-bold">{onDateChange ? "تصفية حسب المجموعة أو الفصل" : "تصفية حسب المقرر"}</label>
            <select id="schedule-calendar-course" className="field text-sm" value={draft.courseId} onChange={(e) => update({courseId:e.target.value})}>
              <option value="">{onDateChange ? "كل المجموعات والفصول" : "كل المقررات"}</option>
              {calendarCourses.map((entry) => <option key={entry.courseId} value={entry.courseId}>
                {filtered.find(lesson=>lesson.courseId===entry.courseId)?.groupName ?? entry.courseId}
              </option>)}
            </select>
          </div>
          {!isLearner && (
            <div>
              <label htmlFor="schedule-calendar-status" className="mb-2 block text-xs font-bold">حالة الحصة</label>
              <select id="schedule-calendar-status" className="field" value={draft.statusFilter} onChange={(e) => update({statusFilter:e.target.value})}>
                <option value="">كل الحالات</option>
                <option value="scheduled">مجدولة</option>
                <option value="cancelled">ملغاة</option>
                <option value="completed">مكتملة</option>
              </select>
            </div>
          )}
          </>}</ResponsiveFilters><p role="status" className="pb-3 text-xs text-muted-foreground col-span-full">{visible.length} حصص في {view === "week" ? "الأسبوع" : "اليوم"} · توقيت القاهرة</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <Badge>بيانات حقيقية · Africa/Cairo</Badge>
          <span>اضغط على الحصة لعرض التفاصيل.</span>
          <span className="md:hidden">اسحب الكالندر أفقيًا، أو اختار عرض اليوم.</span>
        </div>
      </div>

      {!visible.length && (
        <p role="status" className="border-b bg-secondary/40 px-4 py-4 text-sm text-muted-foreground">
          لا توجد حصص في {view === "week" ? "هذا الأسبوع" : "هذا اليوم"}{courseId ? (onDateChange ? " للتصفية المختارة" : " للمقرر المختار") : ""}.
        </p>
      )}

      <div role="region" aria-label={view === "week" ? "تقويم الحصص الأسبوعي القابل للتمرير" : "تقويم حصص اليوم"} tabIndex={0} className="overflow-x-auto">
        <div className={view === "week" ? "min-w-[1050px]" : "min-w-[300px]"}>
          <div className="grid border-b" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="flex items-center justify-center border-e bg-muted/40 text-[10px] text-muted-foreground">القاهرة</div>
            {days.map((day) => (
              <div key={day} className={cn("border-e px-2 py-4 text-center last:border-e-0", day === today && "bg-secondary/60")}>
                <p className="text-xs font-bold">{calendarDateLabel(day, { weekday: "long" })}</p>
                <span className={cn("mx-auto mt-1 flex size-9 items-center justify-center rounded-full text-sm font-bold", day === today ? "bg-primary text-white" : "text-muted-foreground")}>{calendarDateLabel(day, { day: "numeric" })}</span>
              </div>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="relative border-e bg-muted/30" style={{ height }}>
              {hours.map((hour, index) => (
                <span key={hour} className="absolute inset-x-0 pt-1 text-center text-[11px] text-muted-foreground" style={{ top: index * 72 }}>{calendarTime(hour * 60)}</span>
              ))}
            </div>
            {days.map((day) => (
              <div key={day} className={cn("relative border-e last:border-e-0", day === today && "bg-secondary/20")} style={{ height, backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 71px, var(--color-border) 71px, var(--color-border) 72px)" }}>
                <div className="sr-only">حصص {calendarDateLabel(day, { weekday: "long", day: "numeric", month: "long" })}</div>
                {calendarEventLanes(visible.filter((lesson) => lesson.date === day)).map(({ event, lane, lanes }) => (
                  <button type="button" data-calendar-event={event.id} key={event.id} className={cn("absolute overflow-hidden rounded-lg border border-current/15 px-2 py-1.5 text-start shadow-none transition-shadow hover:shadow-none", event.status === "cancelled" && "bg-muted text-muted-foreground")} style={{ top: ((calendarMinutes(event.time) - firstHour * 60) / 60) * 72 + 3, height: Math.max(44, (event.duration / 60) * 72 - 6), insetInlineStart: `calc(${(lane / lanes) * 100}% + 4px)`, width: `calc(${100 / lanes}% - 8px)` }} onClick={() => setSelectedId(event.id)}>
                    <span className="block truncate text-xs font-semibold">{event.status === "cancelled" ? "ملغاة · " : event.status === "completed" ? "مكتملة · " : ""}{event.title}</span>
                    <span className="mt-0.5 block text-[10px]">{calendarTime(calendarMinutes(event.time))} · {event.duration} د</span>
                    <span className="sr-only">{"، " + calendarDateLabel(event.date, { weekday: "long", day: "numeric", month: "long" })}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 border-t p-4 text-[11px] text-muted-foreground">
        <span className="ms-auto">المواعيد من جدول الحصص المسجل.</span>
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-start">
            <DialogTitle>{selected?.title}</DialogTitle>
            <DialogDescription className="pt-2 leading-7">تفاصيل الحصة من جدولك الأسبوعي.</DialogDescription>
          </DialogHeader>
          {selected && (
            <dl className="space-y-4 rounded-xl border p-4 text-sm">
              <div>
                <dt className="mb-1 text-xs text-muted-foreground">التاريخ</dt>
                <dd>{calendarDateLabel(selected.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</dd>
              </div>
              <div>
                <dt className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5" /> الموعد — القاهرة</dt>
                <dd>{calendarTime(calendarMinutes(selected.time))} — {calendarTime(calendarMinutes(selected.time) + selected.duration)} · {selected.duration} دقيقة</dd>
              </div>
              <div>
                <dt className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><GraduationCap aria-hidden="true" className="size-3.5" /> المدرس</dt>
                <dd className="flex items-center gap-2"><TeacherAvatar teacherId={selected.teacherId ?? ""} className="size-6" /> {selected.teacherName}</dd>
              </div>
              {selected.groupName && (
                <div>
                  <dt className="mb-1 text-xs text-muted-foreground">المجموعة</dt>
                  <dd>{selected.groupName}</dd>
                </div>
              )}
              <div>
                <dt className="mb-1 text-xs text-muted-foreground">الحالة</dt>
                <dd>{selected.status === "cancelled" ? "ملغاة" : selected.status === "completed" ? "مكتملة" : "مجدولة"}</dd>
              </div>
              {selected.joinPath && <div>
                <dt className="mb-1 text-xs text-muted-foreground">رابط الحصة</dt>
                <dd><Link href={selected.joinPath} prefetch={false} className="inline-flex min-h-11 items-center underline">تحقّق من إمكانية الانضمام</Link></dd>
              </div>}
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
