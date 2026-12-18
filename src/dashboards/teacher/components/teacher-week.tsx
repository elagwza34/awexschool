"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RoleWeekCalendar, type WeekLesson } from "@/dashboards/shared/role-week-calendar";

export function TeacherWeek({ date, today, lessons }: { date: string; today: string; lessons: WeekLesson[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <div aria-busy={pending}>
    {pending && <p role="status">جارٍ تحميل الجدول…</p>}
    <RoleWeekCalendar role="teacher" preFiltered lessons={lessons} today={today} date={date}
      onDateChange={next => start(() => router.push("/teacher/schedule?date=" + encodeURIComponent(next), { scroll: false }))} />
  </div>;
}
