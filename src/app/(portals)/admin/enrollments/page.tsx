import { PortalShell } from "@/dashboards/shared/portal-shell";
import { ManagementHeader } from "@/dashboards/shared/management-header";
import { AdminEnrollments } from "@/features/enrollments/workspace";

export default function EnrollmentsPage() {
  return (
    <PortalShell role="admin">
      <ManagementHeader
        role="admin"
        title="الربط والمجموعات"
        description="إسناد المقررات والمدرسين، وتنظيم مجموعات الطلاب وربط أولياء الأمور داخل المعاينة."
      />
      <AdminEnrollments />
    </PortalShell>
  );
}
