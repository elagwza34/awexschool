import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { manualMeetingUrl } from "./manual";

export async function MeetingJoinPage({ searchParams }: {
  searchParams: Promise<{ session?: string }>;
}) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account?.roles.some((role) => role === "teacher" || role === "student")) redirect("/account");
  const id = typeof query.session === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(query.session) ? query.session : null;
  const result = id ? await client?.rpc("class_session_join_url", { p_session: id }) : null;
  const link = !result?.error && typeof result?.data === "string" ? manualMeetingUrl(result.data) : null;
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">الانضمام إلى الحصة</h1>
    {link ? <a href={link} referrerPolicy="no-referrer" className="inline-flex min-h-11 items-center rounded-md bg-primary px-3 text-primary-foreground">افتح رابط الحصة</a>
      : <p role="status">رابط المشاركة غير متاح الآن. تحقّق من موعد الحصة وصلاحية الانضمام.</p>}
  </main>;
}
