import { FinanceWorkspace } from "@/features/finance/finance-workspace";

export default function FinancePage({ searchParams }: { searchParams: Promise<{ from?: string; until?: string; tab?:string; student?:string|string[] }> }) {
  return <FinanceWorkspace searchParams={searchParams} />;
}
