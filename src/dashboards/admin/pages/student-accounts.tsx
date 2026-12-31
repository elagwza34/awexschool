import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import { WhatsAppPhone } from "@/shared/components/whatsapp-phone";
import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { sessionClient } from "@/lib/supabase/server";
import { AdminTeachersRoster } from "@/features/teachers/admin-teachers-roster";
import { FamilyLinks } from "@/features/enrollments/family-links";
import type { Evidence } from "@/features/enrollments/family-documents";
import { GuardianAccess } from "@/features/enrollments/guardian-access";
import { ClosureForm } from "@/features/enrollments/closure-form";
import { OperationForm } from "@/features/teachers/operation-form";
import { AdminRecords, AdminStatus } from "../components/admin-records";
import { listWindow } from "../components/admin-list-query";
import type { AdminModuleQuery } from "./admin-module";

const tabs = {
  accounts: "الحسابات",
  registrations: "طلبات التسجيل",
  changes: "طلبات تعديل البيانات",
  guardians: "ربط أولياء الأمور",
  closures: "طلبات إغلاق الحساب",
};
const statuses = { pending: "قيد المراجعة", approved: "مقبول", rejected: "مرفوض" };
type View = keyof typeof tabs;
type Entry = {
  id: string;
  section: View;
  person: string;
  created: string;
  decision: boolean | null;
  guardian_name?: string;
  student_name?: string;
  guardian?: string;
  student?: string;
  removing: boolean;
  contact?: string;
  relation?: string;
  new_student?: boolean;
  body?: string;
  reply?: string;
  executed_at?: string;
  prior_name?: string;
  new_name?: string;
  prior_grade?: string;
  grade?: string;
  official?: string;
  track?: string;
  birth?: string;
  holds?: { access: number; orders: number; refunds: number; cases: number; roles: number };
};
type PrivateDetails = { id: string; photo?: string; phone?: string; email?: string };
type Result = { rows: Entry[]; total: number; counts: Partial<Record<View, number>> | null };
const base = "/admin/people?tab=student&view=";
const date = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});
function title(row: Entry) {
  return row.section === "guardians"
    ? row.removing
      ? "فك الربط"
      : "ربط ولي أمر"
    : row.section === "registrations"
      ? "تسجيل طالب"
      : row.section === "changes"
        ? "تعديل بيانات"
        : "إغلاق حساب";
}

function Details({ row: r, evidence, extra }: { row: Entry; evidence: Evidence[]; extra?: PrivateDetails }) {
  const pending = r.decision === null;
  return (
    <div className="grid gap-4 break-words">
      <p className="text-sm text-muted-foreground">
        {title(r)} · {date.format(new Date(r.created))}
      </p>
      {r.section === "changes" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="rounded-xl bg-slate-50 p-4">
              <h3 className="font-bold">قبل التعديل</h3>
              <p>{r.prior_name || "—"}</p>
              <p>{r.prior_grade || "لا يوجد صف سابق"}</p>
            </section>
            <section className="rounded-xl bg-emerald-50 p-4">
              <h3 className="font-bold">التعديل المطلوب</h3>
              <p>{r.new_name}</p>
              <p>{r.grade}</p>
            </section>
          </div>
          {r.official && (
            <p>
              الاسم الرسمي {r.official} · {r.birth} · {r.track === "languages" ? "لغات" : "عربي"}
            </p>
          )}
          {extra?.photo && (
            <Image
              alt="الصورة المطلوبة"
              width={96}
              height={96}
              unoptimized
              src={"data:image/png;base64," + extra.photo}
            />
          )}
          {(extra?.phone || extra?.email) && (
            <p>
              التواصل المطلوب <bdi>{extra.email}</bdi> {extra.phone && <WhatsAppPhone phone={extra.phone} />}
            </p>
          )}
        </>
      )}
      {r.body && (
        <p className="whitespace-pre-wrap">
          {r.section === "changes" && r.body.includes("\n") ? r.body.slice(r.body.indexOf("\n") + 1) : r.body}
        </p>
      )}
      {r.reply && <p>رد الإدارة · {r.reply}</p>}
      {r.holds && (
        <p>
          وصول نشط {r.holds.access} · التزامات {r.holds.orders} · استرداد {r.holds.refunds} · حالات مفتوحة{" "}
          {r.holds.cases} · أدوار أخرى {r.holds.roles}
        </p>
      )}
      {r.section === "closures" && r.decision && <p>{r.executed_at ? "تم الإغلاق" : "بانتظار تأكيد الطالب"}</p>}
      {r.section === "closures" && pending && <ClosureForm id={r.id} mode="verify" />}
      {r.section === "changes" && pending && <OperationForm id={r.id} />}
      {(r.section === "guardians" || r.section === "registrations") &&
        (pending ? (
          <FamilyLinks
            role="admin"
            data={{ requests: [{ ...r, opened: r.created, paired: r.created, closed: null }], links: [] }}
            intake={
              r.contact
                ? [
                    {
                      request: r.id,
                      contact: r.contact,
                      relation: r.relation ?? "",
                      new_student: !!r.new_student,
                      cleared: r.section === "guardians",
                    },
                  ]
                : []
            }
            evidence={evidence.filter((e) => e.request === r.id)}
          />
        ) : (
          <p>
            ولي الأمر {r.guardian_name} {r.relation && " · " + r.relation}{" "}
            {r.student_name && " · الطالب " + r.student_name}
          </p>
        ))}
    </div>
  );
}

export async function StudentAccounts({ query }: { query: AdminModuleQuery }) {
  const db = await sessionClient();
  const view = (Object.keys(tabs) as View[]).find((k) => k === query.view) ?? "accounts";
  const { start, size, term } = listWindow(query);
  if (query.view === "lookup") {
    const lookup = await db?.rpc("admin_student_requests", {
      p_view: "lookup",
      p_state: "",
      p_term: term,
      p_skip: 0,
      p_take: 1,
    });
    const match = (lookup?.data as Result | null)?.rows?.[0];
    if (match && match.id === term) redirect(base + match.section + "&q=" + encodeURIComponent(term));
    redirect("/admin#pending-title");
  }
  const [response, documents, privateData] = await Promise.all([
    db?.rpc("admin_student_requests", {
      p_view: view,
      p_state: query.state ?? "",
      p_term: term,
      p_skip: start,
      p_take: size,
    }),
    ["guardians", "registrations"].includes(view) ? db?.rpc("family_evidence_history") : null,
    view === "changes" ? db?.rpc("learner_private_versions") : null,
  ]);
  const result = response?.data as Result | null;
  const failed = !result || !Array.isArray(result.rows) || !!response?.error;
  const rows = failed ? [] : result.rows;
  return (
    <div className="min-w-0 space-y-4">
      <ScrollableTabs aria-label="أقسام الطلاب" className="flex gap-2">
        {(Object.keys(tabs) as View[]).map((key) => (
          <Link
            key={key}
            href={base + key}
            aria-current={view === key ? "page" : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold hover:bg-secondary aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-white"
          >
            {tabs[key]}
            {key !== "accounts" && (
              <span
                aria-label="قيد المراجعة"
                className="rounded-full bg-white px-2 py-0.5 text-xs tabular-nums text-emerald-900 ring-1 ring-inset ring-emerald-100"
              >
                {failed ? "—" : (result.counts?.[key] ?? 0)}
              </span>
            )}
          </Link>
        ))}
      </ScrollableTabs>
      {failed && <p role="alert">تعذّر تحميل طلبات الطلاب. أعد المحاولة.</p>}
      {view === "accounts" ? (
        <AdminTeachersRoster tab="student" query={query} />
      ) : (
        <>
          <h2 className="text-lg font-bold">{tabs[view]}</h2>
          {view === "registrations" && (
            <p className="text-sm">
              طلبات تسجيل ابن جديد من ولي الأمر. الموافقة تسمح بالتسجيل فقط، وتُراجع صلاحيات الربط بعد تفعيل
              الحساب.
            </p>
          )}
          {documents?.error || privateData?.error ? (
            <p role="alert">تعذّر تحميل تفاصيل المراجعة. حدّث الصفحة.</p>
          ) : (
            !failed && (
              <AdminRecords
                key={view}
                initialOpen={rows.find((r) => r.id === term)?.id}
                label={tabs[view]}
                search="الاسم أو معرّف الطلب"
                total={result.total}
                filters={[{ key: "state", label: "كل الحالات", values: statuses }]}
                columns={[
                  { label: view === "registrations" ? "ولي الأمر" : "الطالب أو ولي الأمر" },
                  { label: "الطلب" },
                  { label: "تاريخ التقديم" },
                  { label: "الحالة" },
                ]}
                rows={rows.map((r) => {
                  const state = r.decision === null ? "pending" : r.decision ? "approved" : "rejected";
                  return {
                    id: r.id,
                    title: r.person,
                    cells: [
                      r.person,
                      title(r),
                      date.format(new Date(r.created)),
                      <AdminStatus
                        key="state"
                        tone={state === "pending" ? "pending" : state === "approved" ? "success" : "error"}
                      >
                        {statuses[state]}
                      </AdminStatus>,
                    ],
                    details: (
                      <Details
                        row={r}
                        evidence={documents?.data ?? []}
                        extra={privateData?.data?.find((d: PrivateDetails) => d.id === r.id)}
                      />
                    ),
                  };
                })}
              />
            )
          )}
          {view === "guardians" && <GuardianAccess message={query.access} />}
        </>
      )}
    </div>
  );
}
