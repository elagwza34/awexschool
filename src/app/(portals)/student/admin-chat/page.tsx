import { LiveChat } from "@/features/messaging/live-chat";

export default function Page({ searchParams }: { searchParams: Promise<{ contact?: string; user?: string; thread?: string; ticket?: string }> }) {
  return <LiveChat role="student" section="admin-chat" searchParams={searchParams} />;
}
