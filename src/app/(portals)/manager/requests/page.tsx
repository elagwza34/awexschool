import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/features/auth/supabase-server";
import { StaffWorkspaceView } from "@/features/dashboards/staff-workspace";
import { readServiceTickets } from "@/features/dashboards/service-ticket-reads";
import { requestedServiceStatus } from "@/features/dashboards/service-status";

export default async function ManagerRequestsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const account = await getAccount();
  if (!account?.roles.includes("manager")) redirect("/?message=denied");
  const client = await sessionClient();
  const requests = client ? await readServiceTickets(client, account.user.id, "manager") : null;
  const filter = requestedServiceStatus((await searchParams).status);
  return <main id="main-content" className="dashboard-width py-5">
    {requests ? <StaffWorkspaceView key={filter} role="manager" section="requests" persisted requests={requests}
      activity={[]} members={[]} initialFilter={filter} />
      : <p role="alert" className="soft-card p-4">تعذّر تحميل الطلبات المصعّدة حاليًا.</p>}
  </main>;
}
