"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/components/ui/tabs";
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
  return (
    <section className="space-y-4" dir="rtl">
      <Tabs dir="rtl" defaultValue="calendar">
        <TabsList aria-label="أقسام الجدول" className="w-full gap-2 rounded-none border-b bg-transparent p-0">
          <TabsTrigger
            value="calendar"
            className="min-h-11 rounded-none border-b-2 border-transparent bg-transparent px-3 text-sm font-semibold shadow-none hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
          >
            الجدول الأسبوعي
          </TabsTrigger>
          <TabsTrigger
            value="sessions"
            className="min-h-11 rounded-none border-b-2 border-transparent bg-transparent px-3 text-sm font-semibold shadow-none hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
          >
            إدارة الحصص
          </TabsTrigger>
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
