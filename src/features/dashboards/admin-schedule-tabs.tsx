"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RoleWeekCalendar } from "./role-week-calendar";
import { SessionManagementView } from "./session-management";
import type { CalendarLesson } from "./calendar-data";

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
}: {
  lessons: CalendarLesson[];
  groups: AdminGroupOption[];
  sessions: AdminSessionRow[];
}) {
  return (
    <section className="space-y-4" dir="rtl">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">الجدول الأسبوعي</h2>
        <div className="flex w-full justify-end">
          <Tabs defaultValue="calendar">
            <TabsList className="w-fit border-b">
              <TabsTrigger value="calendar">الجدول الأسبوعي</TabsTrigger>
              <TabsTrigger value="sessions">إدارة الحصص</TabsTrigger>
            </TabsList>
            <TabsContent value="calendar" className="mt-4">
              <RoleWeekCalendar
                role="admin"
                lessons={lessons}
                preFiltered
                studentId=""
                teacherId=""
              />
            </TabsContent>
            <TabsContent value="sessions" className="mt-4">
              <SessionManagementView groups={groups} sessions={sessions} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </section>
  );
}
