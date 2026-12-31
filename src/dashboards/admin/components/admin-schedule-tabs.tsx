"use client";

import {useSearchParams} from "next/navigation";
import { RoleWeekCalendar } from "../../shared/role-week-calendar";
import { SessionManagementView } from "../../../features/sessions/session-management";
import type { WeekLesson } from "../../shared/role-week-calendar";

export type AdminGroupOption = {
  id: string;
  name: string;
  teacherId: string;
  teacherName: string;
};

export type AdminSessionRow = {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  teacherId: string;
  teacherName: string;
  starts_at: string;
  ends_at: string;
};

export function AdminScheduleTabs({
  lessons,
  groups,
  sessions,
  today,
}: {
  lessons: WeekLesson[];
  groups: AdminGroupOption[];
  sessions: AdminSessionRow[];
  today?: string;
}) {
  const manage=useSearchParams().get("tab")==="sessions";
  return (
    <section className="space-y-4" dir="rtl">
      <h2 className="font-bold">{manage?"إدارة الحصص":"الجدول الأسبوعي"}</h2>
      {!manage?
          <RoleWeekCalendar
            role="admin"
            lessons={lessons}
            today={today}
            preFiltered
            studentId=""
            teacherId=""
          />
      :
          <SessionManagementView groups={groups} sessions={sessions} />
      }
    </section>
  );
}
