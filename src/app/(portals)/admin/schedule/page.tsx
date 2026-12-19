import { Recordings } from "@/features/integrations/meetings/recordings";
import { SessionRequests } from "@/features/sessions/session-requests";
import { ProviderReviews } from "@/features/integrations/meetings/provider-reviews";
import { LiveOperationsSection } from "@/dashboards/shared/live-operations-section";

export default async function Page({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const { message } = await searchParams;
  return <LiveOperationsSection role="admin" section="schedule" reviews={<>
    <SessionRequests admin message={message} />
    <ProviderReviews message={message} />
    <Recordings admin message={message} />
  </>} />;
}
