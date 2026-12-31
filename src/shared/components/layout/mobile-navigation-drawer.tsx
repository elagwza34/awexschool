"use client";

import { Menu, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import "./dashboard-navigation.css";

export function MobileNavigationDrawer({ title, children, className = "" }: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const backdropPress = useRef(false);
  const interactive = useSyncExternalStore(() => () => {}, () => true, () => false);
  const path = usePathname();
  const query = useSearchParams().toString();

  useEffect(() => {
    const desktop = matchMedia("(min-width: 64rem)");
    const close = () => panel.current?.close();
    desktop.addEventListener("change", close);
    window.addEventListener("hashchange", close);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("hashchange", close);
    };
  }, []);
  useEffect(() => { panel.current?.close(); }, [path, query]);

  function open() {
    const dialog = panel.current!;
    trigger.current?.focus({ preventScroll: true });
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }

  return <>
    <button type="button" aria-label="فتح القائمة" disabled={!interactive} aria-haspopup="dialog"
      aria-controls={id} ref={trigger} onClick={open}
      className="grid size-11 shrink-0 place-items-center rounded-md bg-accent text-primary lg:hidden print:hidden">
      <Menu aria-hidden />
    </button>
    <dialog id={id} dir="rtl" ref={panel} aria-label={"قائمة " + title}
      className={"dashboard-drawer " + className}
      onPointerDown={event => {
        backdropPress.current = event.target === event.currentTarget &&
          event.clientX < event.currentTarget.getBoundingClientRect().left;
      }}
      onPointerCancel={() => { backdropPress.current = false; }}
      onClick={event => {
        const dialog = event.currentTarget;
        if ((event.target instanceof Element && event.target.closest("a[href]")) ||
            (backdropPress.current && event.target === dialog && event.clientX < dialog.getBoundingClientRect().left)) dialog.close();
        backdropPress.current = false;
      }}>
      <div className="sticky top-0 z-10 flex min-h-16 items-center justify-between border-b bg-inherit px-2">
        <strong className="text-base">{title}</strong>
        <button type="button" aria-label="إغلاق القائمة" onClick={() => panel.current?.close()}
          className="grid size-11 place-items-center rounded-md hover:bg-black/10"><X aria-hidden /></button>
      </div>
      {children}
    </dialog>
  </>;
}
