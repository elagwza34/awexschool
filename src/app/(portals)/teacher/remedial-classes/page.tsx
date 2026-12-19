import { TeacherWorkspace, type Query } from "@/dashboards/teacher/pages/workspace";

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <TeacherWorkspace section="remedial" query={await searchParams} />;
}
