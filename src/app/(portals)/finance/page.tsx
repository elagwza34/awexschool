import { FinanceWorkspace } from "@/features/finance/finance-workspace";

export default function FinancePage({ searchParams }: { searchParams: Promise<{ from?: string; until?: string }> }) {
  return <FinanceWorkspace searchParams={searchParams} />;
}
