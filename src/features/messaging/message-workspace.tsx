"use client";
import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {MessageReport} from "./message-report";
import {HelpArticles,TicketActions} from "@/features/support/help-articles";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { RequesterWait } from "@/features/support/requester-wait";
import { createClient } from "@/lib/supabase/browser";
import { OperationForm } from "@/features/teachers/operation-form";
import { Resolution } from "@/features/support/resolution";
import { useInbox } from "./inbox-provider";

type Thread = { id: string; title: string; kind: string; unread: number };
type Ticket = { id: string; title: string; status: string; unread: number };
type Contact = { kind: string; scope: string; counterpart: string | null; title: string };
type Message = { id: string; body: string; created_at: string; mine: boolean; sender_name?: string; asset?: string };
type Case = { id: string; created_at: string; status: string };
type Staff = { id: string; name: string };
type ConversationFilter = "archive" | "all" | "unread" | "tickets";

const pageSize = 40;
const conversationPageSize = 25;
const messagesHref = (key: "thread" | "ticket", id: string) => `/messages?${key}=${encodeURIComponent(id)}`;

function fmt(value: string) {
  return new Date(value).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
}

function unreadLabel(count: number) {
  return count > 99 ? "99+" : count.toLocaleString("ar-EG");
}

export function MessageWorkspace({ threadId, ticketId, roles, supportPortal, guardianStudent, guardianCourse }: {
  guardianStudent?: string; guardianCourse?: string;
  supportPortal?: "teacher" | "student" | "parent";
  threadId?: string; ticketId?: string; roles: string[];
}) {
  const supportOnly = !!supportPortal;
  const studentSupport = supportPortal === "student";
  const ticketHref = (id: string) => supportPortal
    ? (studentSupport ? "/student/support" : supportPortal==="parent" ? "/parent/help" : "/teacher/help") + "?ticket=" + encodeURIComponent(id)
    : messagesHref("ticket",id);
  const inbox = useInbox();
  const accountId = inbox?.accountId;
  const revision = inbox?.revision;
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [error, setError] = useState("");
  const [delivery, setDelivery] = useState<{thread:string;note:string}>();
  const [draft, setDraft] = useState("");
  const [hasAttachment, setHasAttachment] = useState(false);
  const [filter, setFilter] = useState("");
  const [topic,setTopic]=useState("");
  const [category,setCategory]=useState("");
  const [controls,setControls]=useState<Record<string,{archived:boolean;muted:boolean;pin?:string;text?:string;seen?:{id:string;at:string}}>>({});
  const [view, setView] = useState<ConversationFilter>(supportOnly?"tickets":"all");
  const [visibleCount, setVisibleCount] = useState(conversationPageSize);
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  const sendToken = useRef<{ body: string; id: string } | null>(null);
  const marked = useRef<string | null>(null);
  const canAssignCases = roles.includes("admin");
  const canOpenCase = roles.some((role) => ["student", "parent"].includes(role));
  const canAnnounce = roles.includes("admin");
  const selectedThread = threads?.find((thread) => thread.id === threadId);
  const selectedTicket = tickets.find((ticket) => ticket.id === ticketId);
  const allowedThread = selectedThread?.id;
  const allowedTicket = selectedTicket?.id;

  useEffect(() => {
    if (!accountId) return;
    let ignore = false;
    const client = createClient();
    void Promise.all([
      client.rpc("messaging_thread_list"),
      client.rpc("messaging_contact_list"),
      client.rpc("messaging_tickets"),
      client.rpc("my_thread_controls"),
      ...(canAssignCases ? [client.rpc("message_administration_queue"), client.rpc("messaging_case_assignees")] : []),
    ]).then(([threadData, contactData, ticketData, options, queue, assignees]) => {
      if (ignore) return;
      if ([threadData, contactData, ticketData, queue, assignees].some((result) => result?.error)) setError("تعذّر تحميل المحادثات.");
      setControls(options?.data??{});
      setThreads(threadData.data??[]);
      setContacts(contactData.data??[]);
      setTickets(ticketData.data ?? []);
      setCases(queue?.data ?? []);
      setStaff(assignees?.data ?? []);
    });
    return () => { ignore = true; };
  }, [accountId, revision, reload, canAssignCases]);

  const loadMessages = useCallback(async (before?: Message) => {
    const client = createClient();
    if (allowedTicket) return client.rpc("messaging_ticket_history", {
      p_ticket: allowedTicket, p_before: before?.created_at ?? null, p_before_id: before?.id ?? null,
    });
    return client.rpc("thread_files", {
      p_thread: allowedThread, p_before: before?.created_at ?? null, p_before_id: before?.id ?? null,
    });
  }, [allowedThread, allowedTicket]);

  useEffect(() => {
    if (!allowedThread && !allowedTicket) return;
    let ignore = false;
    void loadMessages().then(({ data, error: failure }) => {
      if (ignore) return;
      if (failure) setError("تعذّر تحميل الرسائل.");
      setMessages(data?.slice(0, pageSize) ?? []);
      if (!marked.current) setHasOlder((data?.length ?? 0) > pageSize);
      const latest = data?.[0]?.id;
      if (latest && marked.current !== latest) {
        marked.current = latest;
        const client = createClient();
        const recordRead = allowedThread
          ? client.rpc("mark_message_thread_read", { p_thread: allowedThread, p_message: latest })
          : client.rpc("mark_messaging_ticket_read", { p_ticket: allowedTicket, p_reply: latest });
        void recordRead.then(({ error }) => {
          if (error && marked.current === latest) marked.current = null;
        });
      }
    });
    return () => { ignore = true; };
  }, [allowedThread, allowedTicket, loadMessages, revision, reload]);

  const options=allowedThread?controls[allowedThread]:undefined;
  const pinAllowed=roles.includes("teacher")&&["group","remedial"].includes(selectedThread?.kind??"");
  async function changeThread(action:"mute"|"archive"|"pin",message?:string) {
    if(!allowedThread)return;
    const client=createClient();
    const result=action==="pin"?await client.rpc("pin_class_message",{p_thread:allowedThread,p_message:message??null}):
      await client.rpc("thread_options",{p_thread:allowedThread,p_muted:action==="mute"?!options?.muted:!!options?.muted,
      p_archived:action==="archive"?!options?.archived:!!options?.archived});
    if(result.data!==true){setError("تعذّر تحديث المحادثة");return;}
    if(action==="archive")setView(options?.archived?"all":"archive");
    refresh();
  }
  const refresh = () => setReload((value) => value + 1);

  async function open(contact?: Contact) {
    setPending(true);
    const { data, error: failure } = await createClient().rpc("open_message_thread", {
      p_kind: contact?.kind ?? "administration", p_scope: contact?.scope ?? null, p_counterpart: contact?.counterpart ?? null,
    });
    setPending(false);
    if (failure || !data) setError("تعذّر فتح المحادثة.");
    else window.location.assign(messagesHref("thread", data));
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const attached = allowedThread && !allowedTicket && file instanceof File && file.size > 0;
    // The message RPC requires a nonempty body. Never send the local filename as text.
    const body = draft.trim() || (attached ? "مرفق" : "");
    if (!body || pending) return;
    if (sendToken.current?.body !== body) sendToken.current = { body, id: crypto.randomUUID() };
    setPending(true);
    setError("");
    const client = createClient();
    const parameters = { p_request: sendToken.current.id, p_body: body };
    setDelivery(undefined);
    async function checkDelivery(thread: string) {
      const status = await client.rpc("my_message_held", { p_thread: thread, p_request: parameters.p_request });
      if (status.data === true || status.error) setDelivery({thread, note: status.error
        ? "تعذر التحقق من حالة الرسالة. راجع المحادثة قبل إعادة الإرسال."
        : "الرسالة محجوبة عن المشاركين لحين المراجعة."});
    }
    if (attached && allowedThread) {
      data.set("request",parameters.p_request);
      data.set("body",body);
      const response=await fetch("/api/portal-file?thread="+encodeURIComponent(allowedThread),{method:"POST",body:data}).catch(()=>null);
      setPending(false);
      if(!response?.ok) setError("تعذر إرسال المرفق. راجع صلاحية المحادثة وصيغة الملف وحجمه.");
      else { sendToken.current=null; form.reset(); setHasAttachment(false); setDraft(""); refresh(); await checkDelivery(allowedThread); }
      return;
    }
    const result = allowedTicket
      ? await client.rpc("messaging_reply_to_ticket", { ...parameters, p_ticket: allowedTicket })
      : await client.rpc("send_message", { ...parameters, p_thread: allowedThread });
    setPending(false);
    if (result.error) setError(result.error.message === "messaging_rate_limit" ? "تم إرسال رسائل كثيرة. انتظر قليلًا." : "تعذّر إرسال الرسالة.");
    else {
      sendToken.current = null; setDraft(""); refresh();
      if (allowedThread && !allowedTicket) await checkDelivery(allowedThread);
    }
  }

  async function loadOlder() {
    const before = older.at(-1) ?? messages?.at(-1);
    if (!before) return;
    setPending(true);
    const { data, error: failure } = await loadMessages(before);
    setPending(false);
    if (failure) setError("تعذّر تحميل الرسائل الأقدم.");
    else {
      setOlder((current) => [...current, ...(data ?? []).slice(0, pageSize)]);
      setHasOlder((data?.length ?? 0) > pageSize);
    }
  }

  const ticketToken = useRef<{ payload: string; id: string } | null>(null);
  async function openTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const payload = JSON.stringify(Array.from(values.entries()));
    if (ticketToken.current?.payload !== payload) ticketToken.current = { payload, id: crypto.randomUUID() };
    setPending(true);
    const { data, error: failure } = await createClient().rpc((studentSupport||(!supportOnly&&roles.includes("student")))?"student_open_ticket":"open_service_ticket", {
      p_category:values.get("category"),
      p_request: ticketToken.current.id, p_title: values.get("title"), p_body: values.get("body"),
    });
    setPending(false);
    if (failure || !data) setError("تعذّر فتح طلب الدعم.");
    else window.location.assign(ticketHref(data));
  }

  async function assign(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const assignee = new FormData(event.currentTarget).get("assignee");
    setPending(true);
    const result = await createClient().rpc("assign_message_case", { p_thread: id, p_assignee: assignee });
    setPending(false);
    if (result.error || result.data !== true) setError("تعذّر إسناد المحادثة.");
    else refresh();
  }

  const [announcement, setAnnouncement] = useState("");
  const announcementToken = useRef<{ payload: string; id: string } | null>(null);
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload = JSON.stringify(Array.from(values.entries()));
    if (announcementToken.current?.payload !== payload) announcementToken.current = { payload, id: crypto.randomUUID() };
    setPending(true);
    const { data, error: failure } = await createClient().rpc("publish_in_app_announcement", {
      p_audience: values.get("audience"), p_target: String(values.get("target")).trim(), p_body: values.get("body"),
      p_request: announcementToken.current.id,
    });
    setPending(false);
    setAnnouncement(failure ? "تعذّر نشر الإعلان." : data ? `تم نشر الإعلان إلى ${data} حساب.` : "لم تُضف إشعارات لهذا الإعلان.");
    if (!failure && data) { announcementToken.current = null; form.reset(); }
  }

  if(guardianStudent){
    const choices=contacts.filter(c=>c.kind==="guardian:"+guardianStudent&&(!guardianCourse||c.scope===guardianCourse));
    return <section className="soft-card grid gap-2 p-4">
      {error&&<p role="alert">{error}</p>}
      {threads===null?<p role="status">جارٍ تحميل المدرسين…</p>:!choices.length&&!error&&<p>لا توجد محادثات متاحة لهذا الابن.</p>}
      {choices.map(c=><button type="button" key={c.scope+":"+c.counterpart} className="min-h-11 text-start font-bold underline" disabled={pending} onClick={()=>void open(c)}>{c.title}</button>)}
    </section>;
  }
  const search = filter.trim().toLocaleLowerCase("ar");
  const matches = (title: string) => title.toLocaleLowerCase("ar").includes(search);
  const matchingThreads = threads?.filter(({ id,title, unread }) => Boolean(controls[id]?.archived)===(view==="archive") && matches(title) && (view !== "unread" || unread > 0)) ?? [];
  const matchingTickets = tickets.filter(({ title, unread }) => matches(title) && (view !== "all" ? (view === "unread" ? unread > 0 : true) : true));
  const threadPage = view === "tickets" ? [] : matchingThreads.slice(0, visibleCount);
  const ticketPage = view === "all" || view === "tickets" || view === "unread" ? matchingTickets.slice(0, Math.max(0, visibleCount - threadPage.length)) : [];
  const rows = [...new Map([...(messages ?? []), ...older].map((message) => [message.id, message])).values()].reverse();
  const unreadTotal = (threads ?? []).reduce((sum, item) => sum + (item.unread ?? 0), 0) + tickets.reduce((sum, item) => sum + (item.unread ?? 0), 0);
  const selectedLabel = selectedThread ? (selectedThread.kind === "group" || selectedThread.kind === "remedial" ? "مجموعة" : "محادثة") : selectedTicket ? "طلب دعم" : "";

  const filters: { key: ConversationFilter; label: string }[] = [
    { key: "all", label: "الكل" },
    { key: "unread", label: "غير المقروء" },
    { key: "archive", label: "الأرشيف" },
    { key: "tickets", label: "طلبات الدعم" },
  ];
  return <div dir="rtl" className="space-y-5">
    {error && <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{error} <button type="button" className="text-primary underline" onClick={() => { setError(""); refresh(); }}>حاول مرة أخرى</button></p>}
    {inbox && !inbox.connected && <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">يتم تحديث المحادثات دوريًا.</p>}

    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="soft-card flex min-h-[28rem] flex-col gap-4 p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">{supportOnly?"طلبات الدعم":"صندوق المحادثات"}</h2>
            {unreadTotal > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-primary">{unreadLabel(unreadTotal)} غير مقروء</span>}
          </div>
          <label className="grid gap-1">
            <span className="text-sm font-semibold">بحث</span>
            <input type="search" className="field" aria-label={supportOnly?"بحث في الطلبات":"بحث في المحادثات"} placeholder={supportOnly?"ابحث بعنوان الطلب...":"ابحث باسم المحادثة..."} value={filter} onChange={(event) => { setFilter(event.target.value); setVisibleCount(conversationPageSize); }} />
          </label>
          <ScrollableTabs as="div" role="group" aria-label="تصفية المحادثات" className="flex gap-2">
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => { setView(item.key); setVisibleCount(conversationPageSize); }}
                aria-pressed={view === item.key}
                className={`min-h-9 rounded-full px-3 text-sm font-semibold transition-colors ${view === item.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-primary"}`}
              >
                {item.label}
              </button>
            ))}
          </ScrollableTabs>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {threads === null ? <p role="status" className="text-sm text-muted-foreground">جاري تحميل المحادثات...</p> : !threads.length && !tickets.length ? <p className="text-sm text-muted-foreground">{supportOnly&&view==="tickets"?"لا توجد طلبات دعم بعد.":"لا توجد محادثات بعد."}</p> : null}
          {search && threads !== null && !matchingThreads.length && !matchingTickets.length && <p role="status" className="text-sm text-muted-foreground">لا توجد محادثات مطابقة.</p>}

          <ul className="space-y-1">
            {threadPage.map((item) => {
              const active = item.id === threadId;
              return <li key={item.id}>
                <Link
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-start justify-between gap-3 rounded-lg px-3 py-2 transition-colors ${active ? "bg-primary/10 text-primary" : "hover:bg-muted/60"}`}
                  href={messagesHref("thread", item.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{item.title}</span>
                    <span className="block text-xs text-muted-foreground">{item.kind === "group" || item.kind === "remedial" ? "مجموعة" : "محادثة مباشرة"}</span>
                  </span>
                  {item.unread > 0 && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-primary">{unreadLabel(item.unread)}</span>}
                </Link>
              </li>;
            })}
            {ticketPage.map((ticket) => {
              const active = ticket.id === ticketId;
              return <li key={ticket.id}>
                <Link
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-start justify-between gap-3 rounded-lg px-3 py-2 transition-colors ${active ? "bg-primary/10 text-primary" : "hover:bg-muted/60"}`}
                  href={ticketHref(ticket.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{ticket.title}</span>
                    <span className="block text-xs text-muted-foreground">طلب دعم · {ticket.status === "resolved" ? "مغلق" : "مفتوح"}</span>
                  </span>
                  {ticket.unread > 0 && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-primary">{unreadLabel(ticket.unread)}</span>}
                </Link>
              </li>;
            })}
          </ul>

          {matchingThreads.length + matchingTickets.length > visibleCount &&
            <button type="button" className="mt-3 min-h-11 w-full rounded-lg border border-border px-3 text-sm font-semibold text-primary hover:bg-muted/60"
              onClick={() => setVisibleCount((count) => count + conversationPageSize)}>
              عرض محادثات أخرى
            </button>}
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="text-sm font-bold">إجراءات سريعة</h3>
          <div className="flex flex-wrap gap-2">
            {canOpenCase && <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm font-semibold text-primary hover:bg-muted/60" disabled={pending} onClick={() => void open()}>محادثة مع الإدارة</button>}
          </div>
          {!!contacts.length && <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">محادثة جديدة</summary>
            <ul className="mt-2 space-y-1">
              {contacts.filter(({ title }) => matches(title)).map((contact) => <li key={`${contact.kind}:${contact.scope}:${contact.counterpart}`}>
                <button type="button" className="min-h-10 w-full text-start text-sm text-primary underline" disabled={pending} onClick={() => void open(contact)}>{contact.title}</button>
              </li>)}
            </ul>
          </details>}
          <details open={supportOnly} className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">طلب دعم جديد</summary>
            {studentSupport&&<HelpArticles query={topic} category={category}/>}
            <form onSubmit={openTicket} className="mt-3 grid gap-2">
              <label>نوع الطلب<select name="category" className="field" onChange={e=>setCategory(e.target.value)}>
                <option value="general">استفسار عام</option><option value="technical">دعم فني</option>
                <option value="registration">التسجيل</option><option value="enrollment">الاشتراكات</option>
              </select></label>
              <label className="grid gap-1 text-sm font-semibold">عنوان الطلب<input name="title" className="field" onChange={e=>setTopic(e.target.value)} minLength={3} maxLength={120} required /></label>
              <label className="grid gap-1 text-sm font-semibold">تفاصيل الطلب<textarea name="body" className="field min-h-20" minLength={3} maxLength={2000} required /></label>
              <button type="submit" className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground" disabled={pending}>إرسال طلب الدعم</button>
            </form>
          </details>
        </div>
      </aside>

      <section data-empty={!selectedThread&&!selectedTicket} className="soft-card flex min-h-[28rem] flex-col p-4">
        {threads === null ? null : !selectedThread && !selectedTicket ? (
          <div role="status" className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <p className="text-lg font-semibold">{threadId || ticketId ? "المحادثة غير متاحة" : supportOnly&&view==="tickets"?"اختر طلب دعم":"اختر محادثة"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">{threadId || ticketId ? "قد تكون المحادثة محذوفة أو لم يعد لديك صلاحية الوصول إليها." : supportOnly&&view==="tickets"?"اختر طلبًا لمتابعة الردود أو افتح طلب دعم جديدًا.":"اختر محادثة من القائمة لعرض الرسائل، أو ابدأ محادثة جديدة."}</p>
          </div>
        ) : (
          <>
            <div className="border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 flex-1 break-words text-lg font-bold">{selectedThread?.title ?? selectedTicket?.title}</h2>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{selectedLabel}</span>
                {selectedTicket && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${selectedTicket.status === "resolved" ? "bg-muted text-muted-foreground" : "bg-accent text-primary"}`}>{selectedTicket.status === "resolved" ? "مغلق" : "مفتوح"}</span>}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-auto py-4">
              {hasOlder && <div className="flex justify-center"><button type="button" disabled={pending} className="min-h-10 rounded-lg border border-border px-3 text-sm font-semibold text-primary hover:bg-muted/60" onClick={() => void loadOlder()}>تحميل رسائل أقدم</button></div>}
              {messages === null ? <p role="status" className="text-sm text-muted-foreground">جاري تحميل الرسائل...</p> : !rows.length ? <p className="text-sm text-muted-foreground">لا توجد رسائل بعد. ابدأ المحادثة بإرسال أول رسالة.</p> :
                <ol className="grid gap-3">{rows.map((message) => {
                  const own = message.mine;
                  return <li key={message.id} className={`max-w-[min(90%,38rem)] rounded-2xl px-4 py-3 ${own ? "justify-self-end bg-primary text-primary-foreground" : "justify-self-start bg-muted"}`}>
                    {!own && (selectedThread?.kind === "group" || selectedThread?.kind === "remedial") && message.sender_name &&
                      <p className={`text-xs font-semibold ${own ? "text-primary-foreground/80" : "text-primary"}`}>{message.sender_name}</p>}
                    <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-6">{message.body}</p>
                    {message.asset&&(/\.(ogg|webm)$/.test(message.asset)
                      ? <audio className="max-w-full" aria-label="رسالة صوتية" controls preload="none" src={"/api/portal-file?key="+encodeURIComponent(message.asset)}/>
                      : <a className="underline" href={"/api/portal-file?key="+encodeURIComponent(message.asset)}>فتح المرفق</a>)}
                    {!own&&selectedThread&&roles.includes("student")&&<MessageReport message={message.id}/>}
                    {pinAllowed&&options&&message.id!==options.pin&&<button className="min-h-11 text-xs underline" onClick={()=>changeThread("pin",message.id)}>تثبيت الرسالة</button>}
                    {own&&selectedThread?.kind==="academic"&&options?.seen&&(options.seen.at>message.created_at||
                     (options.seen.at===message.created_at&&options.seen.id>=message.id))&&<span className="text-xs">تمت القراءة</span>}
                    <time className={`mt-1 block text-[11px] ${own ? "text-primary-foreground/75" : "text-muted-foreground"}`} dateTime={message.created_at}>{fmt(message.created_at)}</time>
                  </li>;
                })}</ol>}
            </div>

            {delivery && delivery.thread===allowedThread && <p role="status">{delivery.note}</p>}
            {options&&<div className="flex flex-wrap items-center gap-3 px-3 text-sm">
              <button className="min-h-11 underline" onClick={()=>changeThread("mute")}>{options.muted?"إلغاء الكتم":"كتم الرسائل"}</button>
              <button className="min-h-11 underline" onClick={()=>changeThread("archive")}>{options.archived?"استعادة المحادثة":"أرشفة"}</button>
              {options.pin&&<p className="w-full break-words">مثبتة · {options.text}
                {pinAllowed&&<button className="mx-2 underline" onClick={()=>changeThread("pin")}>إلغاء التثبيت</button>}</p>}
            </div>}
            {studentSupport&&allowedTicket&&<TicketActions key={allowedTicket} ticket={allowedTicket} refresh={refresh}/>}
            {(selectedThread || (selectedTicket && selectedTicket.status !== "resolved")) ? (
              <form onSubmit={send} className="border-t border-border pt-4">
                {allowedThread&&!allowedTicket&&<label className="grid gap-1 text-sm">صورة أو PDF أو تسجيل صوتي Opus حتى ٥ ميجابايت
                  <input className="field min-w-0" name="file" type="file" disabled={pending} accept="image/png,image/jpeg,application/pdf,audio/ogg,audio/webm" onChange={event=>{
                    sendToken.current=null;
                    setHasAttachment(Boolean(event.currentTarget.files?.[0]?.size));
                  }}/>
                </label>}
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">رسالتك</span>
                  <textarea className="field min-h-24" maxLength={2000} value={draft} required={!hasAttachment} disabled={pending} placeholder="اكتب رسالتك هنا..." onChange={(event) => setDraft(event.target.value)} />
                </label>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">{draft.trim().length.toLocaleString("ar-EG")} / 2000</p>
                  <button type="submit" disabled={pending || (!draft.trim() && !hasAttachment)} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">إرسال</button>
                </div>
              </form>
            ) : selectedTicket ? (
              <Resolution ticket={selectedTicket.id} key={selectedTicket.id}/>
            ) : null}
            {selectedTicket && selectedTicket.status !== "resolved" && (roles.includes("support") || roles.includes("customer_service")) &&
              <RequesterWait ticket={selectedTicket.id} key={"wait-"+selectedTicket.id}/>}
            {selectedTicket && (roles.includes("teacher") || supportPortal==="parent") &&
              <OperationForm key={"complaint-"+selectedTicket.id} kind="complaint" resource={selectedTicket.id}/>}
          </>
        )}
      </section>
    </div>

    {(canAssignCases || canAnnounce) && (
      <div className="grid gap-4 lg:grid-cols-2">
        {canAssignCases && <section className="soft-card space-y-3 p-4">
          <div>
            <h2 className="font-bold">المحادثات غير المسندة</h2>
            <p className="mt-1 text-sm text-muted-foreground">محادثات الإدارة التي تحتاج إلى إسناد لمسؤول.</p>
          </div>
          {!cases.length ? <p className="text-sm text-muted-foreground">لا توجد محادثات في الانتظار.</p> : (
            <div className="space-y-3">
              {cases.map((item) => (
                <form key={item.id} onSubmit={(event) => void assign(event, item.id)} className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">محادثة <bdi className="text-muted-foreground">{item.id.slice(0, 8)}</bdi></p>
                    <time className="text-xs text-muted-foreground" dateTime={item.created_at}>{fmt(item.created_at)}</time>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="grid min-w-[12rem] flex-1 gap-1">
                      <span className="text-sm font-semibold">المسؤول</span>
                      <select name="assignee" className="field" required>
                        <option value="">اختر المسؤول</option>
                        {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                      </select>
                    </label>
                    <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">إسناد</button>
                  </div>
                </form>
              ))}
            </div>
          )}
        </section>}

        {canAnnounce && <section className="soft-card space-y-3 p-4">
          <div>
            <h2 className="font-bold">إعلان إداري</h2>
            <p className="mt-1 text-sm text-muted-foreground">أرسل إشعارًا داخل التطبيق لجمهور محدد.</p>
          </div>
          <form onSubmit={publish} className="grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">نوع الجمهور
              <select name="audience" className="field">
                <option value="role">دور</option>
                <option value="group">مجموعة</option>
                <option value="grade">صف</option>
                <option value="user">حساب محدد</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">معرّف الجمهور<input className="field" name="target" required maxLength={100} placeholder="مثال: student أو معرّف المجموعة" /></label>
            <label className="grid gap-1 text-sm font-semibold">نص الإعلان<textarea className="field min-h-24" name="body" required maxLength={2000} placeholder="اكتب نص الإعلان..." /></label>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">نشر الإعلان</button>
              {announcement && <p role="status" className="text-sm text-muted-foreground">{announcement}</p>}
            </div>
          </form>
        </section>}
      </div>
    )}
  </div>;
}
