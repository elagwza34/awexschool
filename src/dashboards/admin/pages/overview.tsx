import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { AdminOverviewDashboard } from "../components/overview/admin-overview-dashboard";
import { loadAdminOverview } from "../components/overview/data";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    social?: string;
    role?: string;
    range?: string;
  }>;
}) {
  const account = await getAccount();

  if (!account?.roles.some((role) => role === "admin" || role === "owner")) {
    redirect("/account");
  }

  const { social, role, range } = await searchParams;

  if (social) {
    redirect(`/admin/settings?social=${encodeURIComponent(social)}#social-links`);
  }

  if (role) {
    redirect(`/admin/permissions?role=${encodeURIComponent(role)}`);
  }

  const client = ownerClient();

  if (!client) {
    return (
      <main id="main-content" tabIndex={-1} className="dashboard-width py-10">
        <div className="soft-card p-6">تعذر الاتصال بقاعدة البيانات.</div>
      </main>
    );
  }

  const canManagePlatform = account.roles.includes("owner") || account.roles.includes("admin");
  const session = await sessionClient();
  const data = await loadAdminOverview({
    owner: client,
    session,
    range,
    canManagePlatform,
  });

  return <AdminOverviewDashboard data={data} />;
}
