import { redirect } from "next/navigation";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { conversationSelection } from "@/features/messaging/conversation-link";
import { MessageWorkspace } from "@/features/messaging/message-workspace";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ thread?: string; ticket?: string; student?: string|string[]; course?: string|string[] }> }) {
  const [account, query] = await Promise.all([getAccount(), searchParams]);
  if (!account) redirect("/login?next=%2Fmessages");
  const { thread, ticket } = conversationSelection(query);
  if (account.roles.length === 1 && account.roles[0] === "teacher") {
    redirect(ticket ? "/teacher/help?ticket="+ticket : "/teacher/inbox"+(thread ? "?thread="+thread : ""));
  }
  if(query.student!==undefined||query.course!==undefined){
    const learners=account.roles.includes("parent")&&!query.thread&&!query.ticket&&(query.course===undefined||typeof query.course==="string"&&/^[a-f0-9-]{36}$/i.test(query.course))
      ?await loadEnrollmentLearners(await sessionClient(),account.user.id):null;
    const current=learners?.state==="ready"?learners.data.find(l=>l.student_id===query.student&&
      (l.guardian_access==null||l.guardian_access.includes("communication"))):null;
    return <main id="main-content" className="dashboard-width space-y-4 py-5">
      {current?<><h1 className="text-2xl font-bold">التواصل بشأن {current.profiles.display_name}</h1>
        <MessageWorkspace key={current.student_id} guardianStudent={current.student_id} guardianCourse={typeof query.course==="string"?query.course:undefined} roles={account.roles}/></>:
        <p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>}
    </main>;
  }
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">المحادثات</h1>
    <MessageWorkspace key={ticket ?? thread ?? "inbox"} threadId={thread} ticketId={ticket} roles={account.roles} />
  </main>;
}
