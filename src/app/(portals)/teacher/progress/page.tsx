import { TeacherWorkspace, type Query } from "@/dashboards/teacher/pages/workspace";

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <TeacherWorkspace section="progress" query={await searchParams} />;
}
