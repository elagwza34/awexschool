"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";
import { useRef, useState } from "react";
import Link from "next/link";
import { Panel, MetricCards } from "./dashboard-panels";
import { TeamManagement } from "../admin/components/team-management";
import { useStaffPreview } from "../../features/support/staff-context";
import { Button } from "@/shared/components/ui/button";
import { RequestReplies } from "../../features/support/request-replies";
import {
  staffRoles,
  staffSections,
  requestStatusLabels,
  type StaffMember,
  type StaffRequest,
  type RequestStatus,
} from "../../features/support/staff-data";
import type { StaffRole } from "./types";
import type { ServiceStatusFilter } from "../../features/support/service-status";
export function StaffWorkspace({
  role,
  section = "overview",
}: {
  role: StaffRole;
  section?: "overview" | "requests" | "team" | "activity";
}) {
  const { members, requests, activity, updateRequest, replyToRequest } = useStaffPreview();
  return <StaffWorkspaceView role={role} section={section} members={members} requests={requests}
    activity={activity} updateRequest={(id, status) => updateRequest(role, id, status)}
    replyToRequest={(id, reply) => replyToRequest(role, id, reply)} />;
}

export function StaffWorkspaceView({
  role, section, members, requests, activity, updateRequest, replyToRequest, escalateRequest, managers = [], persisted = false, initialFilter = "all",
}: {
  role: StaffRole | "customer-service";
  section: "overview" | "requests" | "team" | "activity";
  members: StaffMember[];
  requests: StaffRequest[];
  activity: string[];
  updateRequest?: (id: string, status: RequestStatus) => void | Promise<string | undefined>;
  replyToRequest?: (id: string, reply: string) => string | undefined | Promise<string | undefined>;
  escalateRequest?: (id: string, manager: string) => Promise<string | undefined>;
  managers?: { id: string; name: string }[];
  persisted?: boolean;
  initialFilter?: ServiceStatusFilter;
}) {
  const live = persisted;
  const locks = useRef(new Set<string>());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, { pending?: boolean; error?: string }>>({});

  async function save(id: string, action: () => void | Promise<string | undefined> | string, clearReply = false) {
    if (locks.current.has(id)) return;
    locks.current.add(id);
    setFeedback(previous => ({ ...previous, [id]: { pending: true } }));
    try {
      const error = await action();
      if (!error && clearReply) setDrafts(previous => ({ ...previous, [id]: "" }));
      setFeedback(previous => ({ ...previous, [id]: { error: error || undefined } }));
    } catch {
      setFeedback(previous => ({ ...previous, [id]: {
        error: "انقطع الاتصال ولم نتمكن من تأكيد الحفظ. راجع سجل النشاط قبل إعادة المحاولة.",
      } }));
    } finally {
      locks.current.delete(id);
    }
  }
  const [filter, setFilter] = useState<string>(initialFilter),
    [query, setQuery] = useState("");
  const definition = role === "customer-service" ? { label: "خدمة العملاء", description: "تابع الطلبات المسندة إليك ورد على العملاء." }
    : live && role === "manager" ? { label: "مدير", description: "تابع الطلبات المصعّدة إليك." }
    : live && role === "support" ? { label: "دعم العملاء", description: "تابع طلبات دعم العملاء المسندة إليك." }
    : staffRoles.find((item) => item.id === role)!;
  const visible = requests.filter(
    (item) =>
      (filter === "all" || item.status === filter) &&
      `${item.id} ${item.title} ${item.sender} ${item.contactEmail ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const logs =
    role === "manager"
      ? activity
      : activity.filter((entry) =>
          requests.some((item) => entry.startsWith(`${item.id}:`)),
        );
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">
          {staffSections(role).find((item) => item.id === section)?.label} ·{" "}
          {definition.label}
        </h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          {definition.description} {!live && "نموذج واجهة فقط، بدون صلاحيات أو تواصل فعلي."}
        </p>
      </div>
      {section === "overview" && (
        <>
          <MetricCards
            metrics={[
              {
                label: "الطلبات",
                value: String(requests.length),
                note: live ? "الطلبات المسندة إليك" : "بيانات توضيحية",
                icon: "review",
                tone: "blue",
              },
              {
                label: "قيد المتابعة",
                value: String(
                  requests.filter((item) => item.status !== "resolved").length,
                ),
                note: "طلبات لم تُحل بعد",
                icon: "time",
                tone: "peach",
              },
              {
                label: role === "manager" ? "أعضاء الفريق" : "تم الحل",
                value: String(
                  role === "manager"
                    ? members.length
                    : requests.filter((item) => item.status === "resolved")
                        .length,
                ),
                note: live ? "طلبات مكتملة" : "داخل المعاينة",
                icon: "complete",
                tone: "mint",
              },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {staffSections(role)
              .filter((item) => item.id !== "overview")
              .map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="soft-card flex min-h-20 items-center p-4 font-bold"
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </>
      )}
      {section === "team" && role === "manager" && <TeamManagement />}
      {section === "requests" && (
        <Panel
          title={
            role === "manager" ? "متابعة طلبات الفريق" : live ? "الطلبات المسندة إليك" : "طلباتك في المعاينة"
          }
          subtitle={
            role === "manager"
              ? live ? "الطلبات المصعّدة إليك وردود الفريق." : "متابعة فقط؛ تحديث الحالة من لوحة دعم العملاء."
              : live ? "حدّث الحالة أو أضف ردًا على الطلب." : "حدّث الحالة أو أضف ردًا يظهر لصاحب الطلب في المعاينة."
          }
        >
          <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 lg:grid-cols-2">
            <div>
              <label
                htmlFor="staff-query"
                className="mb-2 block text-sm font-bold"
              >
                البحث في الطلبات
              </label>
              <input
                id="staff-query" type="search"
                className="field"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <ResponsiveFilters values={{filter}} defaults={{filter:"all"}} apply={next=>setFilter(next.filter)}>{(draft,change)=><div>
              <label
                htmlFor="staff-status"
                className="mb-2 block text-sm font-bold"
              >
                حالة الطلب
              </label>
              <select
                id="staff-status"
                className="field"
                value={draft.filter}
                onChange={(event) => change({filter:event.target.value})}
              >
                <option value="all">الكل</option>
                {Object.entries(requestStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>}</ResponsiveFilters>
          </div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span role="status">النتائج {visible.length} من {requests.length}</span>
            {(query || filter !== "all") && <button type="button" className="min-h-11 font-bold text-primary underline"
              onClick={() => { setQuery(""); setFilter("all"); document.getElementById("staff-query")?.focus(); }}>
              مسح عوامل التصفية
            </button>}
          </div>
          <div className="space-y-4">
            {visible.map((item) => (
              <article key={item.id} aria-busy={!!feedback[item.id]?.pending} className="rounded-xl border p-4 [overflow-wrap:anywhere]">
                <p className="text-xs text-muted-foreground">
                  <bdi>{item.id}</bdi> · {item.sender}
                </p>
                {item.contactEmail && <p className="mt-1 break-all text-xs text-muted-foreground"><bdi>{item.contactEmail}</bdi></p>}
                <h3 className="my-3 font-bold">{item.title}</h3>
                <p className="mb-4 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
                  {item.details}
                </p>
                {role === "manager" ? (
                  <p className="text-sm font-bold">
                    {requestStatusLabels[item.status]}
                  </p>
                ) : (
                  <div>
                    <label
                      htmlFor={`request-${item.id}`}
                      className="mb-2 block text-sm font-bold"
                    >
                      حالة الطلب<span className="sr-only"> · {item.title} · <bdi>{item.id}</bdi></span>
                    </label>
                    <select
                      id={`request-${item.id}`}
                      className="field sm:max-w-xs"
                      value={item.status}
                      disabled={feedback[item.id]?.pending || !updateRequest}
                      onChange={event => {
                        const status = event.target.value as RequestStatus;
                        if (updateRequest) void save(item.id, () => updateRequest(item.id, status));
                      }}
                    >
                      {Object.entries(requestStatusLabels).map(
                        ([value, label]) => (
                          <option key={value} value={value} disabled={live && value !== item.status &&
                            !(item.status === "new" && value === "in-progress") &&
                            !(item.status === "in-progress" && value === "resolved")}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                )}
                <RequestReplies replies={item.replies} />
                {replyToRequest && (!live || item.status !== "resolved") && (
                  <form className="mt-4 grid gap-2" onSubmit={async (event) => {
                    event.preventDefault();
                    const body = String(new FormData(event.currentTarget).get("reply") ?? "");
                    await save(item.id, () => replyToRequest(item.id, body), true);
                  }}>
                    <label className="grid gap-2 text-sm font-semibold">رد الفريق
                      <textarea className="field min-h-20 py-2" name="reply" value={drafts[item.id] ?? ""} readOnly={feedback[item.id]?.pending}
                        onChange={event => { const text = event.target.value; setDrafts(previous => ({ ...previous, [item.id]: text })); }} required minLength={3} maxLength={2000} />
                    </label>
                    <Button type="submit" disabled={feedback[item.id]?.pending} className="justify-self-start">إضافة الرد</Button>
                  </form>
                )}
                {live && managers.length > 0 && escalateRequest && item.status !== "resolved" && !item.escalated && (
                  <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={async (event) => {
                    event.preventDefault();
                    const manager = String(new FormData(event.currentTarget).get("manager") ?? "");
                    await save(item.id, () => escalateRequest(item.id, manager));
                  }}>
                    <label className="grid gap-2 text-sm font-semibold">المدير
                      <select className="field" name="manager" disabled={feedback[item.id]?.pending} required>
                        <option value="">اختر مديرًا</option>
                        {managers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                      </select>
                    </label>
                    <Button type="submit" disabled={feedback[item.id]?.pending}>تصعيد الطلب</Button>
                  </form>
                )}
                {feedback[item.id] && <p role={feedback[item.id].error ? "alert" : "status"} className="mt-2 text-sm">
                  {feedback[item.id].pending ? "جارٍ الحفظ…" : feedback[item.id].error ?? (live ? "تم حفظ التحديث." : "تم إضافة الرد.")}
                </p>}
              </article>
            ))}
          </div>
          {!visible.length && (
            <p role="status" className="py-4 text-center">
              {requests.length ? "لا توجد طلبات مطابقة." : "لا توجد طلبات مسندة إليك حاليًا."}
            </p>
          )}
        </Panel>
      )}
      {section === "activity" && (
        <Panel
          title={live ? "سجل النشاط" : "سجل النشاط التجريبي"}
          subtitle={live ? "التحديثات المحفوظة للطلبات المسندة إليك." : "تغييرات هذه الجلسة فقط؛ يُعاد ضبطها عند تحديث الصفحة."}
        >
          {logs.length ? (
            <ul className="space-y-3">
              {logs.map((entry, index) => (
                <li
                  key={`${entry}-${index}`}
                  className="rounded-xl border p-4 text-sm"
                >
                  {entry}
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="py-4 text-sm text-muted-foreground">
              {live ? "لا توجد تغييرات مسجلة." : "لا توجد تغييرات في هذه المعاينة بعد."}
            </p>
          )}
        </Panel>
      )}
    </div>
  );
}
