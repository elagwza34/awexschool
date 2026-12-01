"use client";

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
  return <Link href="/messages" className="inline-flex min-h-11 items-center gap-1 px-2">
    المحادثات
    {unread > 0 && <span className="rounded-full bg-accent px-2 text-sm">
      <span className="sr-only">غير مقروءة </span>{unread > 99 ? "99+" : unread.toLocaleString("ar-EG")}
    </span>}
  </Link>;
}
