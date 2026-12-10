"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/browser";
import { useInbox } from "./inbox-provider";

type Thread = { id: string; title: string; kind: string; unread: number };
type Ticket = { id: string; title: string; status: string; unread: number };
type Contact = { kind: string; scope: string; counterpart: string | null; title: string };
type Message = { id: string; body: string; created_at: string; mine: boolean; sender_name?: string };
type Case = { id: string; created_at: string; status: string };
type Staff = { id: string; name: string };
const pageSize = 40;
const conversationPageSize = 25;
const messagesHref = (key: "thread" | "ticket", id: string) => `/messages?${key}=${encodeURIComponent(id)}`;

export function MessageWorkspace({ threadId, ticketId, roles }: {
  threadId?: string; ticketId?: string; roles: string[];
}) {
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
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(conversationPageSize);
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  const sendToken = useRef<{ body: string; id: string } | null>(null);
  const marked = useRef<string | null>(null);
  const isOwner = roles.includes("owner");
  const canOpenCase = roles.some((role) => ["student", "parent", "teacher"].includes(role));
  const canAnnounce = isOwner || roles.includes("admin");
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
      ...(isOwner ? [client.rpc("message_administration_queue"), client.rpc("messaging_case_assignees")] : []),
    ]).then(([threadData, contactData, ticketData, queue, assignees]) => {
      if (ignore) return;
      if ([threadData, contactData, ticketData, queue, assignees].some((result) => result?.error)) setError("تعذّر تحميل المحادثات.");
      setThreads(threadData.data ?? []);
      setContacts(contactData.data ?? []);
      setTickets(ticketData.data ?? []);
      setCases(queue?.data ?? []);
      setStaff(assignees?.data ?? []);
    });
    return () => { ignore = true; };
  }, [accountId, revision, reload, isOwner]);

  const loadMessages = useCallback(async (before?: Message) => {
    const client = createClient();
    if (allowedTicket) return client.rpc("messaging_ticket_history", {
      p_ticket: allowedTicket, p_before: before?.created_at ?? null, p_before_id: before?.id ?? null,
    });
    return client.rpc("messaging_thread_history", {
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
    const body = draft.trim();
    if (!body || pending) return;
    if (sendToken.current?.body !== body) sendToken.current = { body, id: crypto.randomUUID() };
    setPending(true);
    setError("");
    const client = createClient();
    const parameters = { p_request: sendToken.current.id, p_body: body };
    const result = allowedTicket
      ? await client.rpc("messaging_reply_to_ticket", { ...parameters, p_ticket: allowedTicket })
      : await client.rpc("send_message", { ...parameters, p_thread: allowedThread });
    setPending(false);
    if (result.error) setError(result.error.message === "messaging_rate_limit" ? "تم إرسال رسائل كثيرة. انتظر قليلًا." : "تعذّر إرسال الرسالة.");
    else { sendToken.current = null; setDraft(""); refresh(); }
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
    const { data, error: failure } = await createClient().rpc("messaging_open_ticket", {
      p_request: ticketToken.current.id, p_title: values.get("title"), p_body: values.get("body"),
    });
    setPending(false);
    if (failure || !data) setError("تعذّر فتح طلب الدعم.");
    else window.location.assign(messagesHref("ticket", data));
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

  const search = filter.trim().toLocaleLowerCase("ar");
  const matches = (title: string) => title.toLocaleLowerCase("ar").includes(search);
  const matchingThreads = threads?.filter(({ title }) => matches(title)) ?? [];
  const matchingTickets = tickets.filter(({ title }) => matches(title));
  const threadPage = matchingThreads.slice(0, visibleCount);
  const ticketPage = matchingTickets.slice(0, Math.max(0, visibleCount - threadPage.length));
  const rows = [...new Map([...(messages ?? []), ...older].map((message) => [message.id, message])).values()].reverse();
  return <div dir="rtl" className="space-y-4">
    {error && <p role="alert">{error} <button type="button" className="text-primary underline" onClick={() => { setError(""); refresh(); }}>حاول مرة أخرى</button></p>}
    {inbox && !inbox.connected && <p role="status" className="text-sm text-muted-foreground">يتم تحديث المحادثات دوريًا.</p>}
    <div className="grid items-start gap-4 md:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
      <aside className="soft-card space-y-3 p-4">
        <label className="grid gap-1">البحث في المحادثات<input type="search" className="field" value={filter} onChange={(event) => { setFilter(event.target.value); setVisibleCount(conversationPageSize); }} /></label>
        {threads === null ? <p role="status">جاري تحميل المحادثات...</p> : !threads.length && !tickets.length && <p>لا توجد محادثات بعد.</p>}
        {search && threads !== null && !matchingThreads.length && !matchingTickets.length &&
          <p role="status">لا توجد محادثات مطابقة.</p>}
        <ul>{threadPage.map((item) => <li key={item.id}>
          <Link aria-current={item.id === threadId ? "page" : undefined} className="block min-h-11 py-2 text-primary underline" href={messagesHref("thread", item.id)}>
            {item.title}{item.unread > 0 ? ` (${item.unread} غير مقروء)` : ""}
          </Link></li>)}
          {ticketPage.map((ticket) => <li key={ticket.id}>
            <Link aria-current={ticket.id === ticketId ? "page" : undefined} className="block min-h-11 py-2 text-primary underline" href={messagesHref("ticket", ticket.id)}>
              {ticket.title}{ticket.unread > 0 ? ` (${ticket.unread} غير مقروء)` : ""}
            </Link>
          </li>)}</ul>
        {matchingThreads.length + matchingTickets.length > visibleCount &&
          <button type="button" className="min-h-11 text-primary underline"
            onClick={() => setVisibleCount((count) => count + conversationPageSize)}>
            عرض محادثات أخرى
          </button>}
        {!!contacts.length && <details><summary className="cursor-pointer font-semibold">محادثة جديدة</summary>
          <ul>{contacts.filter(({ title }) => matches(title)).map((contact) => <li key={`${contact.scope}:${contact.counterpart}`}>
            <button type="button" className="min-h-11 text-start text-primary underline" disabled={pending} onClick={() => void open(contact)}>{contact.title}</button>
          </li>)}</ul>
        </details>}
        {canOpenCase && <button type="button" className="min-h-11 text-primary underline" disabled={pending} onClick={() => void open()}>محادثة مع الإدارة</button>}
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">طلب دعم جديد</summary>
          <form onSubmit={openTicket} className="grid gap-2">
            <label className="grid gap-1">عنوان الطلب<input name="title" className="field" minLength={3} maxLength={120} required /></label>
            <label className="grid gap-1">تفاصيل الطلب<textarea name="body" className="field min-h-20" minLength={3} maxLength={2000} required /></label>
            <button type="submit" className="min-h-11 text-primary underline" disabled={pending}>إرسال طلب الدعم</button>
          </form>
        </details>
      </aside>
      <section className="soft-card min-w-0 space-y-4 p-4">
        {!selectedThread && !selectedTicket ? <p>{threadId || ticketId ? "المحادثة غير متاحة." : "اختر محادثة لعرض الرسائل."}</p> : <>
          <h2 className="break-words text-lg font-bold">{selectedThread?.title ?? selectedTicket?.title}</h2>
          {hasOlder && <button type="button" disabled={pending} className="min-h-11 text-primary underline" onClick={() => void loadOlder()}>رسائل أقدم</button>}
          {messages === null ? <p role="status">جاري تحميل الرسائل...</p> : !rows.length ? <p>لا توجد رسائل بعد.</p> :
            <ol className="grid gap-3">{rows.map((message) => {
              const own = message.mine;
              return <li key={message.id} className={`max-w-[90%] rounded-lg p-3 ${own ? "justify-self-end bg-accent" : "justify-self-start bg-secondary"}`}>
                {!own && (selectedThread?.kind === "group" || selectedThread?.kind === "remedial") && message.sender_name &&
                  <p className="text-xs font-semibold">{message.sender_name}</p>}
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p>
                <time className="text-xs text-muted-foreground" dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("ar-EG")}</time>
              </li>;
            })}</ol>}
          {(selectedThread || (selectedTicket && selectedTicket.status !== "resolved")) && <form onSubmit={send} className="grid gap-2">
            <label className="grid gap-1">رسالتك<textarea className="field min-h-20" maxLength={2000} value={draft} required onChange={(event) => setDraft(event.target.value)} /></label>
            <button type="submit" disabled={pending || !draft.trim()} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">إرسال</button>
          </form>}
        </>}
      </section>
    </div>
    {isOwner && <section className="soft-card space-y-2 p-4"><h2 className="font-bold">المحادثات غير المسندة</h2>
      {!cases.length && <p>لا توجد محادثات في الانتظار.</p>}
      {cases.map((item) => <form key={item.id} onSubmit={(event) => void assign(event, item.id)} className="flex flex-wrap items-center gap-2">
        <bdi>{item.id}</bdi><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("ar-EG")}</time>
        <select name="assignee" aria-label="المسؤول" className="field" required><option value="">اختر المسؤول</option>
          {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
        <button type="submit" disabled={pending} className="min-h-11 text-primary underline">إسناد</button>
      </form>)}</section>}
    {canAnnounce && <section className="soft-card p-4">
      <h2 className="font-bold">إعلان إداري</h2>
      <form onSubmit={publish} className="grid gap-2">
        <label className="grid gap-1">نوع الجمهور<select name="audience" className="field"><option value="role">دور</option>
          <option value="group">مجموعة</option><option value="grade">صف</option><option value="user">حساب محدد</option></select></label>
        <label className="grid gap-1">معرّف الجمهور<input className="field" name="target" required maxLength={100} /></label>
        <label className="grid gap-1">نص الإعلان<textarea className="field min-h-20" name="body" required maxLength={2000} /></label>
        <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">نشر الإعلان</button>
        {announcement && <p role="status">{announcement}</p>}
      </form>
    </section>}
  </div>;
}
