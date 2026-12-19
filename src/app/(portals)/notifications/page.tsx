import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export default async function NotificationsPage({searchParams}: {searchParams: Promise<{notice?: string}>}) {
  const {notice} = await searchParams;
  if (!notice) redirect("/account");
  if (typeof notice !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(notice)) notFound();
  const account = await getAccount();
  const client = await sessionClient();
  if (!account || !client) redirect("/login");
  const { data, error } = await client.from("in_app_notifications")
    .select("event_type,detail,created_at")
    .eq("recipient_id", account.user.id).eq("id", notice).maybeSingle();
  if (error || !data) notFound();
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">{data.event_type === "announcement" ? "إعلان إداري" : "تفاصيل الإشعار"}</h1>
    <time dateTime={data.created_at}>{new Date(data.created_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time>
    <p className="soft-card whitespace-pre-wrap break-words p-5">{data.detail || "لا توجد تفاصيل إضافية."}</p>
  </main>;
}
