import { TeacherWorkspace, type Query } from "@/dashboards/teacher/pages/workspace";

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <TeacherWorkspace section="finance" query={await searchParams} />;
}
