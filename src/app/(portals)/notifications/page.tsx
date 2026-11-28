import { redirect } from "next/navigation";
import { getAccount } from "@/features/auth/supabase-server";
import { Notifications } from "@/features/messaging/notifications";

export default async function NotificationsPage() {
  if (!await getAccount()) redirect("/login?next=%2Fnotifications");
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">الإشعارات</h1>
    <Notifications />
  </main>;
}
