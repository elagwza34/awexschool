import { AdminChatSidebar } from "@/features/messaging/admin-chat-sidebar";

export default async function AdminChatPage() {
  return (
    <main id="main-content" className="dashboard-width space-y-4 py-5">
      <h1 className="text-2xl font-bold">شات الإدارة</h1>
      <AdminChatSidebar />
    </main>
  );
}
