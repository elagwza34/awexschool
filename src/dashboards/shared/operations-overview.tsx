import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { requestStatusLabels } from "../../features/support/staff-data";
import { serviceStatuses } from "../../features/support/service-status";

export async function OperationsOverview() {
  const account = await getAccount();
  if (!account?.roles.includes("manager")) redirect("/account");
  const client = await sessionClient();
  const items = await Promise.all(serviceStatuses.map(async (status) => {
    const result = await client?.from("support_requests")
      .select("id", { head: true, count: "exact" })
      .eq("escalated_manager_id", account.user.id)
      .eq("status", status);
    return { status, value: result?.error ? null : result?.count ?? null };
  }));

  return <main id="main-content" className="dashboard-width space-y-5 pt-5 pb-10">
    <h1 className="text-xl font-bold sm:text-2xl">الطلبات المصعّدة إليّ</h1>
    <ul className="grid gap-3 sm:grid-cols-3">
      {items.map(({ status, value }) => <li key={status}>
        <Link href={`/manager/requests?status=${status}`}
          className="soft-card flex min-h-20 items-center justify-between gap-3 p-4 focus-visible:outline-2">
          <span className="font-bold">{requestStatusLabels[status]}</span>
          <span>{value === null ? "غير متاح" : value.toLocaleString("ar-EG")}</span>
        </Link>
      </li>)}
    </ul>
  </main>;
}
