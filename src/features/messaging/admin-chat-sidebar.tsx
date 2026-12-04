"use client";

import { useState, useEffect, useRef, useCallback, type FormEvent } from "react";
import {
  MessageCircle,
  Users,
  Ticket,
  ArrowRight,
  Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/class-names";

const pageSize = 40;
const conversationPageSize = 25;

type Tab = "messages" | "groups" | "tickets";

type Thread = { id: string; title: string; kind: string; unread: number };
type TicketItem = { id: string; title: string; status: string; unread: number };
type Message = { id: string; body: string; created_at: string; mine: boolean; sender_name?: string };

export function AdminChatSidebar() {
  const [activeTab, setActiveTab] = useState<Tab>("messages");
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(conversationPageSize);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const marked = useRef<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const client = createClient();

  const selectedThread = threads?.find((t) => t.id === selectedThreadId);
  const selectedTicket = tickets.find((t) => t.id === selectedTicketId);

  useEffect(() => {
    void Promise.all([
      client.rpc("messaging_thread_list"),
      client.rpc("messaging_tickets"),
    ]).then(([threadData, ticketData]) => {
      if (threadData?.error || ticketData?.error) {
        setError("تعذّر تحميل المحادثات.");
        return;
      }
      setThreads(threadData.data ?? []);
      setTickets(ticketData.data ?? []);
    });
  }, [reload]);

  const loadMessages = useCallback(async (before?: Message) => {
    if (selectedTicketId) {
      return client.rpc("messaging_ticket_history", {
        p_ticket: selectedTicketId,
        p_before: before?.created_at ?? null,
        p_before_id: before?.id ?? null,
      });
    }
    return client.rpc("messaging_thread_history", {
      p_thread: selectedThreadId ?? "",
      p_before: before?.created_at ?? null,
      p_before_id: before?.id ?? null,
    });
  }, [selectedThreadId, selectedTicketId]);

  useEffect(() => {
    if (!selectedThreadId && !selectedTicketId) return;
    let ignore = false;
    void loadMessages().then(({ data, error: failure }) => {
      if (ignore) return;
      if (failure) setError("تعذّر تحميل الرسائل.");
      setMessages(data?.slice(0, pageSize) ?? []);
      setHasOlder((data?.length ?? 0) > pageSize);
      const latest = data?.[0]?.id;
      if (latest && marked.current !== latest) {
        marked.current = latest;
        const recordRead = selectedThreadId
          ? client.rpc("mark_message_thread_read", { p_thread: selectedThreadId, p_message: latest })
          : client.rpc("mark_messaging_ticket_read", { p_ticket: selectedTicketId!, p_reply: latest });
        void recordRead;
      }
    });
    return () => { ignore = true; };
  }, [selectedThreadId, selectedTicketId, loadMessages, reload]);

  const refresh = () => setReload((v) => v + 1);

  async function openThread(threadId: string) {
    setSelectedThreadId(threadId);
    setSelectedTicketId(null);
    setMessages(null);
    setOlder([]);
    setHasOlder(false);
    marked.current = null;
  }

  async function openTicket(ticketId: string) {
    setSelectedTicketId(ticketId);
    setSelectedThreadId(null);
    setMessages(null);
    setOlder([]);
    setHasOlder(false);
    marked.current = null;
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || pending) return;
    setPending(true);
    setError("");
    const result = selectedTicketId
      ? await client.rpc("messaging_reply_to_ticket", { p_request: crypto.randomUUID(), p_body: body, p_ticket: selectedTicketId })
      : await client.rpc("send_message", { p_request: crypto.randomUUID(), p_body: body, p_thread: selectedThreadId! });
    setPending(false);
    if (result.error) {
      setError(result.error.message === "messaging_rate_limit" ? "تم إرسال رسائل كثيرة. انتظر قليلًا." : "تعذّر إرسال الرسالة.");
    } else {
      setDraft("");
      refresh();
    }
  }

  async function loadOlder() {
    const before = older.at(-1) ?? messages?.at(-1);
    if (!before) return;
    setPending(true);
    const { data, error: failure } = await loadMessages(before);
    setPending(false);
    if (failure) {
      setError("تعذّر تحميل الرسائل الأقدم.");
    } else {
      setOlder((curr) => [...curr, ...(data ?? []).slice(0, pageSize)]);
      setHasOlder((data?.length ?? 0) > pageSize);
    }
  }

  const search = filter.trim().toLocaleLowerCase("ar");
  const matches = (title: string) => title.toLocaleLowerCase("ar").includes(search);
  const filteredThreads = threads?.filter(({ title }) => matches(title)) ?? [];
  const filteredTickets = tickets.filter(({ title }) => matches(title));
  const threadPage = filteredThreads.slice(0, visibleCount);
  const ticketPage = filteredTickets.slice(0, Math.max(0, visibleCount - threadPage.length));
  const rows = [...new Map([...(messages ?? []), ...older].map((m) => [m.id, m])).values()].reverse();

  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" });

  return (
    <div dir="rtl" className="space-y-4">
      {error && (
        <p role="alert" className="soft-card p-4 text-sm text-destructive">
          {error} <button type="button" className="text-primary underline ml-2" onClick={() => { setError(""); refresh(); }}>حاول مرة أخرى</button>
        </p>
      )}
      <div className="grid items-start gap-4 md:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="soft-card space-y-3 p-4">
          <div className="flex gap-1 border-b pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("messages")}
              className={cn("flex-1 min-h-10 py-2 text-sm font-medium transition-colors",
                activeTab === "messages" ? "bg-primary text-white rounded-md" : "text-muted-foreground hover:bg-secondary")}
            >
              <MessageCircle className="size-4 mr-1.5" /> الرسائل
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("groups")}
              className={cn("flex-1 min-h-10 py-2 text-sm font-medium transition-colors",
                activeTab === "groups" ? "bg-primary text-white rounded-md" : "text-muted-foreground hover:bg-secondary")}
            >
              <Users className="size-4 mr-1.5" /> شات المجموعات
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tickets")}
              className={cn("flex-1 min-h-10 py-2 text-sm font-medium transition-colors",
                activeTab === "tickets" ? "bg-primary text-white rounded-md" : "text-muted-foreground hover:bg-secondary")}
            >
              <Ticket className="size-4 mr-1.5" /> تذاكر الدعم
            </button>
          </div>
          <label className="grid gap-1">
            <Search aria-hidden="true" className="size-3.5" /> البحث في المحادثات
            <input
              type="search"
              className="field text-sm"
              value={filter}
              onChange={(e) => { setFilter(e.target.value); setVisibleCount(conversationPageSize); }}
            />
          </label>
          {threads === null ? <p role="status">جاري تحميل المحادثات...</p> : null}
          {activeTab === "messages" && (
            <ul className="space-y-1 max-h-[520px] overflow-y-auto p-2">
              {threadPage.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={selectedThreadId === item.id}
                    onClick={() => openThread(item.id)}
                    className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg border p-2 text-start transition-colors",
                      selectedThreadId === item.id ? "border-primary bg-secondary" : "border-transparent hover:bg-muted")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{item.title}</span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">{item.kind}</span>
                      {item.unread > 0 && (
                        <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
                          {item.unread} جديد
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {filteredThreads.length > visibleCount && (
                <button type="button" className="min-h-10 text-primary underline text-sm" onClick={() => setVisibleCount((c) => c + conversationPageSize)}>
                  عرض رسائل أخرى
                </button>
              )}
            </ul>
          )}
          {activeTab === "tickets" && (
            <ul className="space-y-1 max-h-[520px] overflow-y-auto p-2">
              {ticketPage.map((ticket) => (
                <li key={ticket.id}>
                  <button
                    type="button"
                    aria-pressed={selectedTicketId === ticket.id}
                    onClick={() => openTicket(ticket.id)}
                    className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg border p-2 text-start transition-colors",
                      selectedTicketId === ticket.id ? "border-primary bg-secondary" : "border-transparent hover:bg-muted")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{ticket.title}</span>
                      <span className="mt-1 block text-[11px] text-muted-foreground capitalize">{ticket.status}</span>
                      {ticket.unread > 0 && (
                        <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
                          {ticket.unread} جديد
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {activeTab === "groups" && (
            <div className="max-h-[520px] overflow-y-auto p-2">
              <p className="text-sm text-muted-foreground text-center">
                شات المجموعات سيظهر هنا عند إنشاء مجموعات دراسية.
              </p>
            </div>
          )}
        </aside>
        <section className="soft-card min-w-0 space-y-4 p-4">
          {!selectedThreadId && !selectedTicketId ? (
            <p className="text-center text-sm text-muted-foreground py-10">اختر محادثة أو تذكرة لعرض الرسائل.</p>
          ) : (
            <>
              <header className="flex min-h-16 items-center justify-between gap-3 border-b px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Button type="button" variant="ghost" size="icon" aria-label="رجوع" className="md:hidden" onClick={() => { setSelectedThreadId(null); setSelectedTicketId(null); }}>
                    <ArrowRight className="rtl:rotate-180" />
                  </Button>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold">{selectedThreadId ? selectedThread?.title : selectedTicket?.title}</h2>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {selectedThreadId ? selectedThread?.kind : `تذكرة دعم - ${selectedTicket?.status}`}
                    </p>
                  </div>
                </div>
              </header>
              <div
                ref={logRef}
                className="h-[400px] overflow-y-auto bg-[#f6f8f2] p-4 sm:h-[440px] sm:p-4"
              >
                <p className="mb-4 text-center text-[11px] text-muted-foreground">
                  {selectedTicketId ? "رسائل تذكرة الدعم" : "رسائل المحادثة"}
                </p>
                {!messages ? <p role="status">جاري تحميل الرسائل...</p> : !rows.length ? (
                  <p className="text-center text-sm text-muted-foreground">لا توجد رسائل بعد.</p>
                ) : (
                  <ol className="grid gap-3">
                    {rows.map((message) => {
                      const own = message.mine;
                      return (
                        <li key={message.id} className={`max-w-[90%] rounded-lg p-3 ${own ? "justify-self-end bg-primary text-white" : "justify-self-start bg-secondary text-foreground"}`}>
                          {!own && message.sender_name && <p className="text-xs font-bold">{message.sender_name}</p>}
                          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p>
                          <time className="text-xs text-muted-foreground" dateTime={message.created_at}>
                            {date.format(new Date(message.created_at))}
                          </time>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
              {selectedTicketId ? (selectedTicket?.status !== "resolved" ? <form onSubmit={send} className="grid gap-2 border-t pt-4">
                <label className="grid gap-1">رسالتك<textarea className="field min-h-20" maxLength={2000} value={draft} required onChange={(e) => setDraft(e.target.value)} /></label>
                <button type="submit" disabled={pending || !draft.trim()} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">إرسال</button>
              </form> : <p className="text-center text-sm text-muted-foreground py-4">هذه التذكرة مغلقة.</p>) : (
                <form onSubmit={send} className="grid gap-2 border-t pt-4">
                  <label className="grid gap-1">رسالتك<textarea className="field min-h-20" maxLength={2000} value={draft} required onChange={(e) => setDraft(e.target.value)} /></label>
                  <button type="submit" disabled={pending || !draft.trim()} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">إرسال</button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
