import { DashboardHeader } from "./dashboard-header";
import { DashboardKpiGrid } from "./dashboard-kpi-grid";
import { PlatformPerformancePanel } from "./platform-performance-panel";
import { PendingRequestsPanel } from "./pending-requests-panel";
import { QuickActionsPanel } from "./quick-actions-panel";
import { ManagementOverviewGrid } from "./management-overview-grid";
import { RecentActivityPanel } from "./recent-activity-panel";
import { NotificationsPreviewPanel } from "./notifications-preview-panel";
import AttendanceOverviewCard from "@/features/attendance/components/AttendanceOverviewCard";
import type { OverviewData } from "./types";

export function AdminOverviewDashboard({ data }: { data: OverviewData }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="dashboard-width space-y-4 pt-5 pb-10"
    >
      <DashboardHeader range={data.range} />

      <DashboardKpiGrid cards={data.kpis} />

      <AttendanceOverviewCard />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <PlatformPerformancePanel series={data.chart} />
        </div>
        <div className="min-w-0 lg:col-span-1">
          <PendingRequestsPanel requests={data.pending} />
        </div>
      </div>

      <QuickActionsPanel canManagePlatform={data.canManagePlatform} />

      <ManagementOverviewGrid cards={data.management} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <RecentActivityPanel items={data.activity} />
        </div>
        <div className="min-w-0 lg:col-span-1">
          <NotificationsPreviewPanel items={data.notifications} error={data.notificationsError} />
        </div>
      </div>

      <footer className="border-t pt-4 text-xs text-muted-foreground">
        آخر تحديث للبيانات:{" "}
        {new Date().toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}
      </footer>
    </main>
  );
}