import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import Link from "next/link";

export interface AdminTabItem {
  id: string;
  href: string;
  label: string;
}

// Shared underline tab bar used across admin section pages (matches /admin/teachers).
export function AdminTabNav({
  label,
  items,
  active,
}: {
  label: string;
  items: readonly AdminTabItem[];
  active?: string;
}) {
  return (
    <ScrollableTabs aria-label={label} className="flex gap-2 overflow-x-auto border-b">
      {items.map(({ id, href, label: text }) => (
        <Link
          key={id}
          href={href}
          aria-current={active === id ? "page" : undefined}
          className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-semibold hover:bg-accent aria-[current=page]:border-primary aria-[current=page]:text-primary"
        >
          {text}
        </Link>
      ))}
    </ScrollableTabs>
  );
}