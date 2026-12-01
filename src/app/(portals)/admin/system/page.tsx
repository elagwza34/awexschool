import AdministrationModule, { type AdminModuleQuery } from "@/features/dashboards/admin-module";

export default function Page({ searchParams }: { searchParams: Promise<AdminModuleQuery> }) {
  return <AdministrationModule module="system" searchParams={searchParams} />;
}
