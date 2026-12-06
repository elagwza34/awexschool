import { notFound } from "next/navigation";
import { Bell } from "lucide-react";
import { LivePortalNavigation } from "@/shared/components/layout/live-portal-navigation";
import { AdminOverviewDashboard } from "@/dashboards/admin/components/overview/admin-overview-dashboard";
import { buildFixtureOverview } from "@/dashboards/admin/components/overview/fixtures";
import type { RangeKey } from "@/dashboards/admin/components/overview/types";

export const dynamic = "force-dynamic";

// Test-only visual QA harness. It renders the real dashboard components with
// deterministic fixtures and is hard-disabled outside an explicit test build so
// it can never become a publicly reachable production route.
function isEnabled() {
  if (process.env.NODE_ENV === "production") return false;
  return (
    process.env.NEXT_PUBLIC_LIVESCHOOL_ENV === "test" ||
    process.env.LIVESCHOOL_ENV === "test"
  );
}

function FixtureBell() {
  return (
    <span className="relative inline-flex min-h-11 items-center px-2" aria-hidden="true">
      <Bell className="size-5" />
      <span className="absolute end-1 top-2 rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
        4
      </span>
    </span>
  );
}

export default async function VisualQaPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  if (!isEnabled()) notFound();
  const { range } = await searchParams;
  const parsed: RangeKey = range === "7" || range === "90" ? range : "30";
  const data = buildFixtureOverview(parsed);

  return (
    <LivePortalNavigation
      name="أحمد المدير"
      roles={["admin"]}
      notifications={<FixtureBell />}
    >
      <AdminOverviewDashboard data={data} />
    </LivePortalNavigation>
  );
}