import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { meetingHost, token } from "./provider-sync";
import type { Provider } from "./provider-requests";

const names = { google: "Google Meet", teams: "Microsoft Teams", zoom: "Zoom" };
type Review = {
  id: string; title: string; start: string; current: Provider; revision: string;
  next: Provider | null; ready: boolean; state: string;
};

async function approve(form: FormData) {
  "use server";
  if (!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const provider = String(form.get("provider"));
  const failed = "/admin/approvals?message=provider-error";
  if (!Object.hasOwn(names, provider) || form.get("confirm") !== "yes") redirect(failed);
  try {
    meetingHost(provider as Provider);
    await token(provider as Provider);
  } catch { redirect(failed); }
  const saved = await (await sessionClient(true))?.rpc("approve_meeting_provider", {
    p_session: form.get("session"), p_revision: form.get("revision"),
    p_provider: provider, p_reason: form.get("reason"),
  });
  if (saved?.data !== true) redirect(failed);
  revalidatePath("/admin/approvals");
  revalidatePath("/teacher/sessions");
  redirect("/admin/approvals?message=provider-pending");
}

export async function ProviderReviews({ message }: { message?: string }) {
  if (!(await getAccount())?.roles.includes("admin")) return null;
  const result = await (await sessionClient())?.rpc("meeting_provider_queue");
  if (result?.error || !Array.isArray(result?.data)) return <p role="alert">تعذر تحميل مزودي الاجتماعات.</p>;
  const date = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">تغيير مزود الاجتماع قبل فتح الحصة</h2>
    {message === "provider-error" && <p role="alert">تعذر الاعتماد. راجع إعداد المزود وآخر حالة للحصة.</p>}
    {message === "provider-pending" && <p role="status">تم تسجيل الموافقة. تغيير الاجتماع قيد التنفيذ.</p>}
    {!result.data.length && <p>لا توجد اجتماعات مجدولة للمراجعة.</p>}
    {result.data.map((row: Review) => <article key={row.id} className="border-t pt-3">
      <h3>{row.title} · {date.format(new Date(row.start))} بتوقيت القاهرة · {names[row.current]}</h3>
      {row.ready ? <form action={approve} className="grid gap-3">
        <input type="hidden" name="session" value={row.id} />
        <input type="hidden" name="revision" value={row.revision} />
        <label>المزود البديل<select name="provider" className="field" required defaultValue="">
          <option disabled value="">اختر المزود</option>
          {Object.entries(names).filter(([id]) => id !== row.current).map(([id, name]) =>
            <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>سبب التغيير<textarea name="reason" className="field" maxLength={500} required /></label>
        <label><input type="checkbox" name="confirm" value="yes" required /> أوافق على وقف الدخول من المنصة لحين تأكيد إغلاق الاجتماع السابق وتجهيز البديل.</label>
        <button className="min-h-11 underline">اعتماد تغيير المزود</button>
      </form> : <p>{row.next && "البديل المطلوب " + names[row.next] + " · "}
        {["rejected","reconcile"].includes(row.state) ? "يتطلب مراجعة لدى المزود" :
          row.state === "done" ? "انتهت نافذة التغيير قبل الدخول" : "قيد المزامنة"}</p>}
    </article>)}
  </section>;
}
