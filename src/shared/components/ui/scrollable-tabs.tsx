"use client";

import type { ComponentProps } from "react";
import "./scrollable-tabs.css";

// Move only the row. scrollIntoView would also move the page or enclosing dialog.
export function observeTabRow(row: HTMLElement | null) {
  if (!row) return;

  const reveal = () => {
    const selected = row.querySelector(':scope > :is([aria-current="page"],[aria-selected="true"],[aria-pressed="true"])');
    if (!selected || row.scrollWidth <= row.clientWidth) return;
    const bounds = row.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    const delta = tab.left < bounds.left ? tab.left - bounds.left :
      tab.right > bounds.right ? tab.right - bounds.right : 0;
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
  return () => {
    changes.disconnect();
    resize.disconnect();
  };
}

export function ScrollableTabs({ as: Tag = "nav", ...props }: Omit<ComponentProps<"nav">, "ref"> & { as?: "nav" | "div" }) {
  return <Tag {...props} data-scroll-tabs="" ref={observeTabRow} />;
}
