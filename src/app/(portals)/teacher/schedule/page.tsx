import { TeacherSessions, type TeacherSessionQuery } from "@/dashboards/teacher/pages/teacher-sessions";

export default function Page({ searchParams }: { searchParams: TeacherSessionQuery }) {
  return <TeacherSessions searchParams={searchParams} calendar />;
}
