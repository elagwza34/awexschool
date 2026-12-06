import Link from "next/link";
import {
  BookOpen,
  Layers,
  LifeBuoy,
  School,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/shared/utils/class-names";
import type { ManagementCard, ManagementIcon, TrendPoint } from "./types";

const iconMap: Record<ManagementIcon, LucideIcon> = {
  users: Users,
  content: BookOpen,
  groups: Layers,
  remedial: School,
  finance: Wallet,
  support: LifeBuoy,
};

function MiniBars({ points }: { points: TrendPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.value));
  return (
    <div
      className="mt-3 flex h-14 items-end gap-1 overflow-hidden"
      aria-hidden="true"
    >
      {points.map((point, index) => (
        <span
          key={`${point.label}-${index}`}
          className="flex-1 rounded-t bg-[#a7e0c8]"
          style={{ height: `${Math.max(6, (point.value / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

export function ManagementOverviewCard({ card }: { card: ManagementCard }) {
  const Icon = iconMap[card.icon];
  return (
    <article
      className={cn(
        "soft-card flex h-full min-w-0 flex-col p-4 sm:p-5",
        card.wide && "xl:col-span-2",
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ecf7f1] text-primary"
        >
          <Icon className="size-4" />
        </span>
        <h3 className="text-[15px] font-bold leading-snug">{card.title}</h3>
      </div>
      <dl className="space-y-1.5">
        {card.rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 border-b border-dashed border-border pb-1.5 last:border-b-0 last:pb-0"
          >
            <dt className="min-w-0 truncate text-xs text-muted-foreground">
              {row.label}
            </dt>
            <dd className="shrink-0 text-sm font-bold tabular-nums">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {card.chart && card.chart.length > 0 && (
        <div className="mt-auto">
          <p className="mt-2 text-[11px] text-muted-foreground">
            {card.chartLabel ?? "الاتجاه"}
          </p>
          <MiniBars points={card.chart} />
        </div>
      )}
      <Link
        href={card.href}
        className="mt-auto inline-flex min-h-9 items-center gap-1 pt-3 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {card.linkLabel}
      </Link>
    </article>
  );
}