import { PortalShell } from "@/dashboards/shared/portal-shell";
import { ManagementHeader } from "@/dashboards/shared/management-header";
import { TeamManagement } from "@/dashboards/admin/components/team-management";

export default function AdminTeamPage() {
  return (
    <PortalShell role="admin">
      <ManagementHeader
        role="admin"
        title="فريق الإدارة"
        description="إضافة أعضاء بأدوار مدير ودعم فني ضمن المعاينة فقط."
      />
      <TeamManagement editable />
    </PortalShell>
  );
}
