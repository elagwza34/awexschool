"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/browser";

const Inbox = createContext<{ accountId: string; roles: string[]; revision: number; connected: boolean } | null>(null);

export function InboxProvider({ accountId, roles, children }: { accountId: string; roles: string[]; children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [connected, setConnected] = useState(false);
  const prevAccountIdRef = useRef(accountId);

  // Reset messaging state when the account changes to prevent cross-account leakage.
  useEffect(() => {
    if (prevAccountIdRef.current !== accountId) {
      prevAccountIdRef.current = accountId;
      setRevision(0);
      setConnected(false);
    }
  }, [accountId]);

  useEffect(() => {
    const client = createClient();
    let mounted = true;
    const refresh = () => setRevision((value) => value + 1);
    const channel = client.channel(`liveschool:inbox:${accountId}`, { config: { private: true } })
      .on("broadcast", { event: "refresh" }, refresh);
    void client.realtime.setAuth().then(() => {
      if (!mounted) return;
      channel.subscribe((status) => {
        if (!mounted) return;
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
      });
    }).catch(() => {
      if (mounted) setConnected(false);
    });
    const reconcile = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", reconcile);
    window.addEventListener("online", reconcile);
    const interval = window.setInterval(reconcile, 30_000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("online", reconcile);
      void client.removeChannel(channel);
    };
  }, [accountId]);

  return <Inbox.Provider value={{ accountId, roles, revision, connected }}>{children}</Inbox.Provider>;
}

export function useInbox() {
  return useContext(Inbox);
}
