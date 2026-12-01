import { CustomerServiceWorkspace } from "@/dashboards/customer-service/components/customer-service-workspace";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ before?: string | string[] }> }) {
  return <CustomerServiceWorkspace section="activity" technical before={(await searchParams).before} />;
}
