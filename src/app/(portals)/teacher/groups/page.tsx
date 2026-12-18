import { LiveOperationsSection } from "@/dashboards/shared/live-operations-section";
import { GroupDetail, type GroupQuery } from "@/dashboards/teacher/pages/group-detail";

export default async function Page({ searchParams }: { searchParams: Promise<GroupQuery> }) {
  const query = await searchParams;
  if (query.group !== undefined) return <GroupDetail query={query} />;
  return <LiveOperationsSection role="teacher" section="groups" requestedPage={query.page} />;
}
