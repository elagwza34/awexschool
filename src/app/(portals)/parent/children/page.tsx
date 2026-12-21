import { FamilyPanel } from "@/features/enrollments/family-panel";
import { ChildrenOverview } from "@/dashboards/parent/pages/overview";

export const metadata = { title: "أبنائي" };

export default function ChildrenPage() {
  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">أبنائي</h1>
    <ChildrenOverview compact/>
    <div id="family" className="scroll-mt-24"><FamilyPanel role="parent"/></div>
  </main>;
}
