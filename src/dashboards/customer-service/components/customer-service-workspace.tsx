import { redirect } from "next/navigation";
import Link from "next/link";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { StaffWorkspaceView } from "../../shared/staff-workspace";
import { escalateCustomerRequest, replyToCustomerRequest, replyToTechnicalRequest, updateCustomerRequest, updateTechnicalRequest } from "./customer-service-actions";
import { readServiceTickets, serviceCategories } from "../../../features/support/service-ticket-reads";
import { serviceActivityCursor } from "../../../features/support/service-status";

const events: Record<string, string> = {
  assigned: "تم إسناد الطلب", reply: "تم إضافة رد", status: "تم تحديث الحالة", escalated: "تم تصعيد الطلب",
};

export async function CustomerServiceWorkspace({ section, technical = false, before }: {
  section: "overview" | "requests" | "activity";
  technical?: boolean;
  before?: string | string[];
}) {
  const account = await getAccount();
  const role = technical ? "support" : "customer_service";
  if (!account?.roles.includes(role)) redirect("/?message=denied");
  const client = await sessionClient();
  if (section === "activity") {
    const href = technical ? "/support/activity" : "/customer-service/activity";
    const cursor = serviceActivityCursor(before);
    const validCursor = before === undefined || cursor !== null;
    const pageSize = 25;
    let query = validCursor && client ? client.from("support_request_activity")
      .select("id,request_id,event_type,created_at,support_requests!inner(assigned_staff_id,service_category)")
      .eq("support_requests.assigned_staff_id", account.user.id)
      .in("support_requests.service_category", serviceCategories[role])
      .order("id", { ascending: false }).limit(pageSize + 1) : null;
    if (query && cursor) query = query.lt("id", cursor);
    const result = query ? await query : null;
    const rows = result?.data ?? [];
    const visible = rows.slice(0, pageSize);
    const next = rows.length > pageSize ? serviceActivityCursor(String(visible.at(-1)?.id)) : null;
    const format = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" });
    return <main id="main-content" className="dashboard-width space-y-4 py-5">
      <h1 className="text-2xl font-bold">سجل النشاط</h1>
      <p>التحديثات المحفوظة للطلبات المسندة إليك.</p>
      {(!result || result.error) ? <p role="alert" className="soft-card p-4">تعذّر تحميل سجل النشاط حاليًا.</p>
        : !rows.length ? <p role="status" className="soft-card p-4">لا توجد تغييرات مسجلة.</p>
          : <ul className="space-y-2">
            {visible.map((row) => <li key={row.id} className="soft-card space-y-1 p-4">
              <p>{events[row.event_type] ?? row.event_type}</p>
              <p className="break-all text-sm text-muted-foreground"><bdi>{row.request_id}</bdi> · {format.format(new Date(row.created_at))}</p>
            </li>)}
          </ul>}
      <nav aria-label="صفحات سجل النشاط" className="flex flex-wrap gap-4">
        {before !== undefined && <Link href={href} className="inline-flex min-h-11 items-center underline">أحدث التحديثات</Link>}
        {next && <Link href={`${href}?before=${next}`} className="inline-flex min-h-11 items-center underline">تحديثات أقدم</Link>}
      </nav>
    </main>;
  }
  const [tickets, managers] = client ? await Promise.all([
    readServiceTickets(client, account.user.id, role),
    !technical && section === "requests" ? client.rpc("service_escalation_targets") : null,
  ]) : [null, null];
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    {!tickets || managers?.error
      ? <p role="alert" className="soft-card p-4">تعذّر تحميل الطلبات حاليًا.</p>
      : <StaffWorkspaceView
        role={technical ? "support" : "customer-service"}
        persisted
        section={section}
        members={[]}
        requests={tickets}
        activity={[]}
        managers={managers?.data ?? []}
        updateRequest={technical ? updateTechnicalRequest : updateCustomerRequest}
        replyToRequest={technical ? replyToTechnicalRequest : replyToCustomerRequest}
        escalateRequest={technical ? undefined : escalateCustomerRequest}
      />}
  </main>;
}
