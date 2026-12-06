import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { AdminOverviewDashboard } from "@/dashboards/admin/components/overview/admin-overview-dashboard";
import { loadAdminOverview } from "@/dashboards/admin/components/overview/data";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    social?: string;
    role?: string;
    accountUpdate?: string;
    range?: string;
  }>;
}) {
  const account = await getAccount();

  if (
    !account?.roles.some(
      (role) => role === "admin" || role === "owner"
    )
  ) {
    redirect("/account");
  }

  const { social, role, range } = await searchParams;

  const canManagePlatform = account.roles.includes("admin");

  if (social) {
    redirect(
      `/admin/settings?social=${encodeURIComponent(social)}#social-links`
    );
  }

  if (role) {
    redirect(
      `/admin/permissions?role=${encodeURIComponent(role)}`
    );
  }

  const owner = ownerClient();

  if (!owner) {
    return (
      <main className="dashboard-width py-10">
        <div className="soft-card p-6">
          تعذر الاتصال بقاعدة البيانات.
        </div>
      </main>
    );
  }

  const session = await sessionClient();

  const data = await loadAdminOverview({
    account,
    owner,
    session,
    range,
    canManagePlatform,
  });

  return <AdminOverviewDashboard data={data} />;
}