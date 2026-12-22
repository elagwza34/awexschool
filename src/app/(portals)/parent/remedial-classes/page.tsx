import { GuardianRecommendations } from "@/features/remedial-classes/guardian-recommendations";
import { RemedialClassesPage, type RemedialQuery } from "@/dashboards/shared/remedial-classes-page";

export default async function Page({ searchParams }: { searchParams: Promise<RemedialQuery & {student?:string|string[]}> }) {
  const query = await searchParams;
  if (query.student !== undefined) return <GuardianRecommendations student={query.student} failed={query.state === "failed"} />;
  return <RemedialClassesPage path="/parent/remedial-classes" searchParams={searchParams} />;
}
