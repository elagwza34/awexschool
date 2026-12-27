import Link from "next/link";
import { ArrowLeft, Bell, CircleAlert } from "lucide-react";
import { cn } from "@/shared/utils/class-names";
import { DashboardEmptyState } from "./dashboard-empty-state";
import { formatCount } from "./format";
import type { PendingRequest } from "./types";

export function PendingRequestsPanel({ requests }: { requests: PendingRequest[] }) {
  const actionable = requests.filter((request) => (request.count ?? 0) > 0);
  return (
    <section
      aria-labelledby="pending-title"
      className="soft-card flex min-w-0 flex-col p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="pending-title" className="text-[17px] font-bold sm:text-lg">
          الطلبات المعلقة
        </h2>
        <Link
          href="/admin/people?tab=requests"
          className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          عرض الكل
          <ArrowLeft aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {actionable.length > 0 || requests.some(request => request.count === null) ? (
        <ul className="divide-y divide-border">
          {requests.map((request) => {
            const count = request.count ?? 0;
            const Icon = request.tone === "warning" ? CircleAlert : Bell;
            return (
              <li key={request.id}>
                <Link
                  href={request.href}
                  className="flex min-h-14 items-center gap-3 py-2.5 hover:bg-[#fbfdfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      request.tone === "warning"
                        ? "bg-[#fdf3e7] text-[#b45309]"
                        : "bg-[#eef4fb] text-[#2563eb]",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {request.title}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {request.description}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums",
                      count > 0
                        ? "bg-[#fdf3e7] text-[#b45309]"
                        : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {formatCount(request.count)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <DashboardEmptyState
          title="لا توجد طلبات معلقة"
          description="جميع الطلبات تمت مراجعتها حاليًا."
        />
      )}
    </section>
  );
}