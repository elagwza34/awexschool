import { RemedialClassesPage, type RemedialQuery } from "@/dashboards/admin/pages/remedial-classes";

export default function Page({ searchParams }: { searchParams: Promise<RemedialQuery> }) {
  return <RemedialClassesPage path="/admin/remedial-classes" searchParams={searchParams} />;
}
