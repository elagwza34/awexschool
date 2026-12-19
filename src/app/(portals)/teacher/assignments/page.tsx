import { TeacherWorkspace, type Query } from "@/dashboards/teacher/pages/workspace";

export const metadata = { title: "الاختبارات والواجبات" };

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <TeacherWorkspace section="assignments" query={await searchParams} />;
}
