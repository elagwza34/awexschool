import { LiveOperationsSection } from "@/dashboards/shared/live-operations-section";

export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string | string[]; child?: string | string[] }> }) {
  const { student, child } = await searchParams;
  return <LiveOperationsSection role="parent" section="schedule" requestedLearner={student} selectedChildren={child} />;
}
