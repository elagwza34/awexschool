"use client";

import { Bell } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

export function NotificationMenu({ children, unread, onExpand, menuRef, actions }: {
  children: ReactNode;
  unread?: number | null;
  onExpand?: (open: boolean) => void;
  menuRef?: RefObject<HTMLDetailsElement | null>;
  actions?: ReactNode;
}) {
  const local = useRef<HTMLDetailsElement>(null);
  const root = menuRef ?? local;
  const panel = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const pathname = usePathname();
  const query = useSearchParams().toString();

  useEffect(() => {
    if (root.current) root.current.open = false;
  }, [pathname, query, root]);

  useEffect(() => {
    const menu = root.current;
    if (!expanded || !menu) return;
    const close = () => { menu.open = false; };
    const dismiss = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(menu)) return close();
      // Mobile browsers may retarget a gutter tap to the nearest row.
      const list = panel.current;
      if (event instanceof PointerEvent && event.pointerType === "touch" && list && path.includes(list)) {
        const rect = list.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX >= rect.right ||
            event.clientY < rect.top || event.clientY >= rect.bottom) close();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !menu.open) return;
      close();
      menu.querySelector("summary")?.focus({ preventScroll: true });
    };
    const position = () => alignPanel(menu, panel.current);
    position();
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position);
    window.addEventListener("hashchange", close);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
      window.removeEventListener("hashchange", close);
    };
  }, [expanded, root]);

  return <details ref={root} className="relative shrink-0 text-sm"
    onToggle={event => {
      const menu = event.currentTarget;
      if (menu.open) {
        alignPanel(menu, panel.current);
        if (panel.current) panel.current.scrollTop = 0;
      }
      setExpanded(menu.open);
      onExpand?.(menu.open);
    }}
    onClick={event => {
      if (!menuRef && event.target instanceof Element && event.target.closest("a")) event.currentTarget.open = false;
    }}>
    <summary onClick={event => {
      const menu = event.currentTarget.closest("details");
      if (!menu) return;
      event.preventDefault();
      menu.open = !menu.open;
      if (menu.open) alignPanel(menu, panel.current);
      setExpanded(menu.open);
    }} aria-label={unread ? `الإشعارات، غير مقروءة: ${unread}` : "الإشعارات"}
      className="relative grid size-11 cursor-pointer list-none place-items-center rounded-lg bg-emerald-50 text-primary hover:bg-secondary focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
      <Bell size={21} aria-hidden="true" />
      {unread != null && unread > 0 && <span aria-hidden="true" className="absolute end-0 top-0 rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
    </summary>
    <section ref={panel} dir="rtl" aria-label="قائمة الإشعارات"
      className="fixed left-3 top-16 z-50 w-[min(464px,calc(100%-24px))] overflow-y-auto overscroll-contain rounded-xl border bg-white text-start text-sm font-normal text-foreground shadow-lg [overflow-wrap:anywhere]">
      <div className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b bg-white px-3">
        <strong>الإشعارات</strong>
        {actions}
      </div>
      {children}
    </section>
  </details>;
}

// Anchor to the bell's left edge in RTL, leaving both viewport gutters intact.
function alignPanel(menu: HTMLDetailsElement, panel: HTMLElement | null) {
  if (!menu.open || !panel) return;
  const bell = menu.getBoundingClientRect();
  const top = Math.max(8, bell.bottom + 6);
  panel.style.left = "clamp(12px, " + bell.left + "px, 100% - 476px)";
  panel.style.top = top + "px";
  panel.style.maxHeight = "min(34rem, calc(100dvh - " + (top + 12) + "px))";
}
