"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import "./scrollable-tabs.css";

// Move only the row. scrollIntoView would also move the page or enclosing dialog.
export function observeTabRow(row: HTMLElement | null) {
  if (!row) return;

  const reveal = () => {
    const selected = row.querySelector(
      ':is([aria-current]:not([aria-current="false"]),[aria-selected="true"],[aria-pressed="true"],[data-state="active"])',
    );
    if (!selected || row.scrollWidth <= row.clientWidth) return;
    const bounds = row.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    const left = bounds.left + row.clientLeft;
    const right = left + row.clientWidth;
    // Keep the RTL start visible even when a single label exceeds the viewport.
    const delta = tab.right > right || tab.width > row.clientWidth ? tab.right - right :
      tab.left < left ? tab.left - left : 0;
    if (delta) row.scrollBy({ left: delta });
  };
  const resize = new ResizeObserver(reveal);
  const observeSize = () => {
    resize.disconnect();
    resize.observe(row);
    for (const child of row.children) resize.observe(child);
  };
  const changes = new MutationObserver(records => {
    if (records.some(record => record.type === "childList")) observeSize();
    reveal();
  });
  changes.observe(row, { subtree: true, childList: true, attributeFilter: ["aria-current", "aria-selected", "aria-pressed"] });
  observeSize();
  reveal();
  return () => {
    changes.disconnect();
    resize.disconnect();
  };
}

export function ScrollableTabs({ as: Tag = "nav", ...props }: Omit<ComponentProps<"nav">, "ref"> & { as?: "nav" | "div" | "ol" }) {
  return <Tag dir="rtl" {...props} data-scroll-tabs="" ref={observeTabRow} />;
}

function subscribeHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export function SectionTabs({ label, links, className }: {
  label: string;
  links: readonly { href: `#${string}`; label: string }[];
  className?: string;
}) {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const selected = links.find(link => link.href === hash) ?? links[0];
  return <ScrollableTabs aria-label={label} className="gap-2 print:hidden">
    {links.map(link => <a key={link.href} href={link.href} className={className}
      aria-current={link === selected ? "location" : undefined}>{link.label}</a>)}
  </ScrollableTabs>;
}
