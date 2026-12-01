import { CustomerServiceWorkspace } from "@/dashboards/customer-service/components/customer-service-workspace";

export default async function CustomerServiceActivityPage({ searchParams }: { searchParams: Promise<{ before?: string | string[] }> }) {
  return <CustomerServiceWorkspace section="activity" before={(await searchParams).before} />;
}
