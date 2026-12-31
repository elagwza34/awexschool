import { getAccount, sessionClient } from "@/lib/supabase/server";
import { AdminRecords, AdminStatus } from "@/dashboards/admin/components/admin-records";
import { listWindow, queueQuery } from "@/dashboards/admin/components/admin-list-query";
import { TeacherPanel } from "./teacher-panel";
import { Decision, VideoSettings } from "./review-controls";
import { IntroPlayer } from "./player";
import { states, providers, type Version, date, sourceName } from "./sources";

export async function VideoPanel({ settings = false }: { settings?: boolean }) {
  const user = await getAccount();
  if (!user?.roles.includes(settings ? "admin" : "teacher")) return null;
  const db = await sessionClient(),
    config = (await db?.rpc("intro_config"))?.data;
  if (!config?.formats) return <p role="alert">تعذّر تحميل إعدادات الفيديو التعريفي.</p>;
  if (settings) return <VideoSettings config={config} />;
  const result = await db?.rpc("intro_rows", { p_admin: false }).order("created", { ascending: false });
  if (!result?.data) return <p role="alert">تعذّر تحميل الفيديوهات.</p>;
  return <TeacherPanel config={config} teacher={user.user.id} rows={result.data} />;
}
export async function VideoQueue({ query }: { query: object }) {
  if (!(await getAccount())?.roles.includes("admin")) return null;
  const db = await sessionClient(),
    q = queueQuery(query, "intro") as Record<string, string>;
  const { start, end, term, pattern, ascending } = listWindow(q);
  const sort = ["name", "submitted", "duration", "state"].includes(q.sort) ? q.sort : "submitted";
  let request = db
    ?.rpc("intro_rows", { p_admin: true }, { count: "exact" })
    .order(sort, { ascending: q.sort ? ascending : false })
    .order("id")
    .range(start, end);
  if (term) request = request?.ilike("name", pattern);
  if (q.state) request = request?.eq("state", q.state);
  if (q.source) request = request?.eq("source", q.source);
  if (/^\d{4}-\d\d-\d\d$/.test(q.day)) {
    const from = Date.parse(q.day);
    if (Number.isFinite(from))
      request = request
        ?.gte("submitted", new Date(from).toISOString())
        .lt("submitted", new Date(from + 86400000).toISOString());
  }
  const result = await request;
  if (!result?.data) return <p id="videos" className="scroll-mt-24" role="alert">تعذّر تحميل طلبات الفيديو. حدّث الصفحة لإعادة المحاولة.</p>;
  const { draft, ...filters } = states;
  return (
    <section id="videos" className="scroll-mt-24 grid min-w-0 gap-3">
      <h2 className="text-lg font-bold">الفيديوهات التعريفية</h2>
      <AdminRecords
        scope="intro"
        label="مراجعة الفيديو التعريفي"
        detailSize="xl"
        search="اسم المدرّس"
        total={result.count}
        filters={[
          { key: "state", label: "كل الحالات", values: filters },
          { key:"day", label:"تاريخ التقديم UTC",date:true,values:{} },
          { key: "source", label: "كل المصادر", values: { upload: "رفع مباشر", ...providers } },
        ]}
        columns={[
          { label: "المدرّس", sort: "name" },
          { label: "التخصص" },
          { label: "الطلب" },
          { label: "المصدر" },
          { label: "المدة", sort: "duration" },
          { label: "التقديم", sort: "submitted" },
          { label: "الحالة", sort: "state" },
          { label: "المراجع" },
        ]}
        rows={(result.data as Version[])
          .filter((v) => states[v.state] !== draft)
          .map((v) => ({
            id: v.id,
            title: v.name,
            cells: [
              v.name,
              v.subject,
              v.previous ? "تحديث" : "إضافة",
              sourceName(v),
              v.duration ? v.duration + " ثانية" : "تحقق يدوي",
              date(v.submitted),
              <AdminStatus
                key="state"
                tone={
                  v.state === "published"
                    ? "success"
                    : v.state === "rejected"
                      ? "error"
                      : v.state === "under_review"
                        ? "info"
                        : "pending"
                }
              >
                {states[v.state]}
              </AdminStatus>,
              v.reviewer,
            ],
            details: (
              <div className="grid gap-4">
                <p>
                  مرجع الطلب · <bdi>{v.id}</bdi> ·{" "}
                  {v.bytes ? (v.bytes / 1048576).toFixed(2) + " MB" : "رابط خارجي · " + v.media}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {v.current_id && v.current_id !== v.id && (
                    <div>
                      المنشور حاليًا
                      <IntroPlayer id={v.current_id} />
                    </div>
                  )}
                  <div>
                    نسخة الطلب
                    <IntroPlayer id={v.id} />
                  </div>
                </div>
                <p>
                  التحقق من المصدر · {date(v.verified)} {v.reason && " · " + v.reason}
                </p>
                <ol>
                  {v.history?.map((h) => (
                    <li key={h.at}>
                      {states[h.event]} · {date(h.at)}
                    </li>
                  ))}
                </ol>
                <Decision key={v.state} video={v} />
              </div>
            ),
          }))}
      >
        <form action="/admin/people#videos" className="hidden lg:flex items-center gap-2">
          <input type="hidden" name="tab" value="teacher" />
          <input type="hidden" name="view" value="reviews" />
          {Object.entries(q)
            .filter(([k]) => !["day", "page"].includes(k))
            .map(([key, value]) => (
              <input key={key} type="hidden" name={"intro." + key} value={value} />
            ))}
          <input
            className="admin-control"
            type="date"
            name="intro.day"
            aria-label="تاريخ التقديم UTC"
            defaultValue={q.day}
          />
          <button className="admin-action">تصفية بالتاريخ</button>
        </form>
      </AdminRecords>
    </section>
  );
}
