"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/components/ui/tabs";
import { RoleWeekCalendar } from "../../shared/role-week-calendar";
import { SessionManagementView } from "../../../features/sessions/session-management";
import type { CalendarLesson } from "../../shared/calendar-data";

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
  lessons: CalendarLesson[];
  groups: AdminGroupOption[];
  sessions: AdminSessionRow[];
  today?: string;
}) {
  return (
    <section className="space-y-4" dir="rtl">
      <Tabs defaultValue="calendar">
        <TabsList className="w-fit border-b">
          <TabsTrigger value="calendar">الجدول الأسبوعي</TabsTrigger>
          <TabsTrigger value="sessions">إدارة الحصص</TabsTrigger>
        </TabsList>
        <TabsContent value="calendar" className="mt-4">
          <RoleWeekCalendar
            role="admin"
            lessons={lessons}
            today={today}
            preFiltered
            studentId=""
            teacherId=""
          />
        </TabsContent>
        <TabsContent value="sessions" className="mt-4">
          <SessionManagementView groups={groups} sessions={sessions} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
