"use client";

import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { useInbox } from "./inbox-provider";

export function MessageShortcut() {
  const inbox = useInbox();
  const accountId = inbox?.accountId;
  const revision = inbox?.revision;
  const [unreadFor, setUnreadFor] = useState<{ accountId: string; count: number } | null>(null);
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    const client = createClient();
    void Promise.all([client.rpc("messaging_thread_list"), client.rpc("messaging_tickets")]).then((results) => {
      if (!active) return;
      if (results.some(({ error }) => error)) {
        setUnreadFor(null);
        return;
      }
      const count = results.flatMap(({ data }) => data ?? []).reduce((sum, row) => {
        const value = Number(row.unread);
        return sum + (Number.isSafeInteger(value) && value > 0 ? value : 0);
      }, 0);
      setUnreadFor({ accountId, count });
    });
    return () => { active = false; };
  }, [accountId, revision]);
  const unread = unreadFor?.accountId === accountId ? unreadFor?.count ?? 0 : 0;
  return <Link href="/messages" className="relative grid size-11 shrink-0 place-items-center rounded-lg text-primary">
    <MessagesSquare aria-hidden size={21} />
    <span className="sr-only">المحادثات</span>
    {unread > 0 && <span className="absolute end-0 top-0 rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
      <span className="sr-only">غير مقروءة </span>{unread > 99 ? "99+" : unread.toLocaleString("ar-EG")}
    </span>}
  </Link>;
}
