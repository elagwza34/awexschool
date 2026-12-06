import Link from "next/link";
import { CreditCard, GraduationCap, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/utils/class-names";
import type { KpiCard, KpiIcon } from "./types";

const iconMap: Record<KpiIcon, LucideIcon> = {
  students: Users,
  teachers: GraduationCap,
  pending: Users,
  payments: CreditCard,
};

export function DashboardKpiCard({ card }: { card: KpiCard }) {
  const Icon = iconMap[card.icon];
  return (
    <Link
      href={card.href}
      className="soft-card group flex h-full flex-col gap-2 p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-muted-foreground">
          {card.title}
        </span>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full bg-[#ecf7f1] text-primary",
          )}
          aria-hidden="true"
        >
          <Icon className="size-4" />
        </span>
      </span>
      <span className="text-[22px] font-bold leading-tight tabular-nums sm:text-[30px]">
        {card.value}
      </span>
      <span className="mt-auto flex items-center gap-1 text-[11px] text-muted-foreground">
        {card.note}
      </span>
    </Link>
  );
}