import { redirect } from "next/navigation";
import { getAccount } from "@/lib/supabase/server";
import { conversationSelection } from "@/features/messaging/conversation-link";
import { MessageWorkspace } from "@/features/messaging/message-workspace";

export default async function Support({searchParams}: {searchParams: Promise<{ticket?: string}>}) {
  const account = await getAccount();
  if (!account?.roles.includes("student")) redirect("/account");
  const {ticket} = conversationSelection({ticket:(await searchParams).ticket});
  return <main id="main-content" className="dashboard-width space-y-4"><h1 className="text-2xl font-bold">المساعدة والدعم</h1>
    <MessageWorkspace key={ticket ?? "support"} roles={["student"]} supportPortal="student" ticketId={ticket}/></main>;
}
