"use client";

import { Bell } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function NotificationMenu({ children, unread, onExpand }: {
  children: ReactNode;
  unread?: number | null;
  onExpand?: (open: boolean) => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      const menu = root.current;
      if (menu && !event.composedPath().includes(menu)) menu.open = false;
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [expanded]);

  return <details ref={root} className="relative shrink-0 text-sm"
    onToggle={event => {
      setExpanded(event.currentTarget.open);
      onExpand?.(event.currentTarget.open);
    }}
    onClick={event => {
      if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.open = false;
    }}
    onKeyDown={event => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
    <summary aria-label={unread ? `الإشعارات، غير مقروءة: ${unread}` : "الإشعارات"}
      className="relative grid size-11 cursor-pointer list-none place-items-center rounded-lg bg-emerald-50 text-primary hover:bg-secondary focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
      <Bell size={21} aria-hidden="true" />
      {unread != null && unread > 0 && <span aria-hidden="true" className="absolute end-0 top-0 rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
    </summary>
    <section aria-label="قائمة الإشعارات" className="absolute end-0 z-30 mt-2 max-h-[min(65dvh,32rem)] w-[min(85vw,22rem)] overflow-y-auto rounded-xl border bg-white p-4 text-foreground shadow-lg max-sm:fixed max-sm:inset-x-3 max-sm:w-auto">
      {children}
    </section>
  </details>;
}
