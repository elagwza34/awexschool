import { redirect } from "next/navigation";
import { dashboardRoles } from "@/features/auth/dashboard-roles";
import { ReportPermissions } from "@/features/finance/report-permissions";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { AdminPermissions } from "@/dashboards/admin/components/admin-permissions";

export const metadata = { title: "إدارة صلاحيات الأدوار | لوحة الإدارة" };

export default async function AdminPermissionsPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) redirect("/account");
  const { role } = await searchParams;
  const selected = dashboardRoles.find(entry => entry.role === role)?.role ?? "admin";
  const scopes = selected === "admin" ? await (await sessionClient())?.rpc("finance_report_scopes") : null;
  return <AdminPermissions role={selected}>
    {selected === "admin" && (scopes?.data && !scopes.error
      ? <ReportPermissions initial={scopes.data}/>
      : <p role="alert">تعذّر التحقق من تفويضات التقارير المالية.</p>)}
  </AdminPermissions>;
}
