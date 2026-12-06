import Link from "next/link";
import { ArrowLeft, History } from "lucide-react";
import { DashboardEmptyState } from "./dashboard-empty-state";
import type { ActivityItem } from "./types";

export function RecentActivityPanel({ items }: { items: ActivityItem[] }) {
  return (
    <section
      aria-labelledby="activity-title"
      className="soft-card min-w-0 p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="activity-title" className="text-[17px] font-bold sm:text-lg">
          أحدث النشاطات
        </h2>
        <Link
          href="/reports"
          className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          عرض الكل
          <ArrowLeft aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {items.length > 0 ? (
        <ol className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ecf7f1] text-primary"
              >
                <History className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {item.href ? (
                    <Link href={item.href} className="hover:text-primary hover:underline">
                      {item.description}
                    </Link>
                  ) : (
                    item.description
                  )}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {item.entity}
                </p>
              </div>
              <time className="shrink-0 text-[11px] text-muted-foreground">
                {item.at}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <DashboardEmptyState
          title="لا يوجد نشاط حديث"
          description="ستظهر هنا آخر العمليات على المنصة."
        />
      )}
    </section>
  );
}