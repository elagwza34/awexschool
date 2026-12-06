import Link from "next/link";
import { ArrowLeft, Bell } from "lucide-react";
import { cn } from "@/shared/utils/class-names";
import { DashboardEmptyState } from "./dashboard-empty-state";
import { DashboardErrorState } from "./dashboard-error-state";
import type { NotificationItem } from "./types";

export function NotificationsPreviewPanel({
  items,
  error = false,
}: {
  items: NotificationItem[];
  error?: boolean;
}) {
  return (
    <section
      aria-labelledby="notifications-title"
      className="soft-card min-w-0 p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="notifications-title" className="text-[17px] font-bold sm:text-lg">
          الإشعارات
        </h2>
        <Link
          href="/notifications"
          className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          عرض الكل
          <ArrowLeft aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {error ? (
        <DashboardErrorState
          title="تعذر تحميل الإشعارات"
          description="تعذر جلب الإشعارات. حاول تحديث الصفحة."
        />
      ) : items.length > 0 ? (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href ?? "/notifications"}
                className="flex min-h-12 items-start gap-2.5 py-2.5 hover:bg-[#fbfdfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    item.unread ? "bg-primary" : "bg-border",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-xs font-semibold">
                    {item.text}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {item.at}
                  </span>
                </span>
                {item.unread && <Bell className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <DashboardEmptyState
          title="لا توجد إشعارات"
          description="ستظهر هنا آخر التنبيهات الموجهة إليك."
        />
      )}
    </section>
  );
}