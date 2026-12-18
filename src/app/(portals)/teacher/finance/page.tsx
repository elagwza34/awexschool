import { LiveOperationsSection } from "@/dashboards/shared/live-operations-section";

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <LiveOperationsSection role="teacher" section="finance" requestedPage={(await searchParams).page} />;
}
