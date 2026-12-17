import { LiveOperationsSection } from "@/dashboards/shared/live-operations-section";

export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string | string[] }> }) {
  return <LiveOperationsSection role="parent" section="schedule" requestedLearner={(await searchParams).student} />;
}
