import type { Metadata } from "next";
import { PortalShell } from "@/dashboards/shared/portal-shell";
import { ManagementHeader } from "@/dashboards/shared/management-header";
import { AdminUsersWorkspace } from "@/dashboards/admin/components/admin-users-workspace";

export const metadata: Metadata = { title: "إدارة المستخدمين والأدوار" };
export default function AdminUsersPage() {
  return (
    <PortalShell role="admin">
      <ManagementHeader
        role="admin"
        title="المستخدمون والأدوار"
        description="إدارة المستخدمين في مساحة مستقلة عن المحتوى، مع تابات للطالب وولي الأمر والمدرس والإدارة، وبحث مستقل داخل كل دور."
      />
      <AdminUsersWorkspace />
    </PortalShell>
  );
}
