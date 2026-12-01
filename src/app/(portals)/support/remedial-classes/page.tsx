import { RemedialClassesPage, type RemedialQuery } from "@/dashboards/shared/remedial-classes-page";

export default function Page({ searchParams }: { searchParams: Promise<RemedialQuery> }) {
  return <RemedialClassesPage path="/support/remedial-classes" searchParams={searchParams} />;
}
