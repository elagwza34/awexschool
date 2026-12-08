import AdministrationModule, { type AdminModuleQuery } from "@/dashboards/admin/pages/admin-module";
import { AdminLearningGroups } from "@/features/enrollments/admin-learning-groups";

export default async function Page({ searchParams }: { searchParams: Promise<AdminModuleQuery> }) {
  const query = await searchParams;
  if (!query.group && !query.saved) {
    return <AdministrationModule module="groups" searchParams={Promise.resolve({ ...query, tab: "requests" })} />;
  }
  return (
    <main id="main-content" className="dashboard-width py-5">
      <AdminLearningGroups searchParams={searchParams} />
    </main>
  );
}
