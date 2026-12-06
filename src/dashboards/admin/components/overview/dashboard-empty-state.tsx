import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

export function DashboardEmptyState({
  title = "لا توجد بيانات",
  description,
  icon,
}: {
  title?: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-[#fbfdfc] px-4 py-8 text-center">
      <span className="text-primary" aria-hidden="true">
        {icon ?? <Inbox className="size-6" />}
      </span>
      <p className="text-sm font-semibold">{title}</p>
      {description && (
        <p className="max-w-xs text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}