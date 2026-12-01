import AdministrationModule, { type AdminModuleQuery } from "@/dashboards/admin/pages/admin-module";

export default function Page({ searchParams }: { searchParams: Promise<AdminModuleQuery> }) {
  return <AdministrationModule module="attendance" searchParams={searchParams} />;
}
