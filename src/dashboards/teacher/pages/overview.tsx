import { TeacherWorkspace, type Query } from "./workspace";

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <TeacherWorkspace section="overview" query={await searchParams} />;
}
