import { RemedialClassesPage, type RemedialQuery } from "@/dashboards/shared/remedial-classes-page";

export default function Page({ searchParams }: { searchParams: Promise<RemedialQuery> }) {
  return <RemedialClassesPage path="/teacher/remedial-classes" searchParams={searchParams} />;
}
