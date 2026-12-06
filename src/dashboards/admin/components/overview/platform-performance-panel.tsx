"use client";

import { useState } from "react";
import { cn } from "@/shared/utils/class-names";
import { AreaChart } from "./area-chart";
import { DashboardEmptyState } from "./dashboard-empty-state";
import { formatCount } from "./format";
import type { ChartSeries } from "./types";

export function PlatformPerformancePanel({ series }: { series: ChartSeries[] }) {
  const [active, setActive] = useState(series[0]?.key ?? "");
  const current = series.find((item) => item.key === active) ?? series[0];
  const points = current?.points ?? [];
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const peak = points.reduce(
    (best, point) => (point.value > best.value ? point : best),
    { label: "", value: 0 },
  );

  return (
    <section
      aria-labelledby="performance-title"
      className="soft-card flex min-w-0 flex-col p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="performance-title" className="text-[17px] font-bold sm:text-lg">
          أداء المنصة
        </h2>
        <div
          role="tablist"
          aria-label="مؤشرات الأداء"
          className="flex flex-wrap gap-1 rounded-lg bg-[#f1f6f3] p-1"
        >
          {series.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={`tab-${item.key}`}
              aria-selected={item.key === current?.key}
              aria-controls="performance-panel"
              onClick={() => setActive(item.key)}
              className={cn(
                "min-h-8 rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                item.key === current?.key
                  ? "bg-white text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div id="performance-panel" role="tabpanel" aria-labelledby={`tab-${current?.key}`} className="min-w-0">
        {points.length > 0 ? (
          <>
            <div className="mb-2 flex flex-wrap items-end gap-x-6 gap-y-1">
              <div>
                <p className="text-[11px] text-muted-foreground">إجمالي الفترة</p>
                <p className="text-2xl font-bold tabular-nums">{formatCount(total)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">أعلى يوم</p>
                <p className="text-sm font-semibold tabular-nums">
                  {formatCount(peak.value)}
                  {peak.label && (
                    <span className="ms-1 text-[11px] font-normal text-muted-foreground">
                      · {peak.label}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <AreaChart
              points={points}
              gradientId={`grad-${current?.key ?? "chart"}`}
              ariaLabel={current?.label ?? "الأداء"}
            />
          </>
        ) : (
          <DashboardEmptyState
            title="لا توجد بيانات كافية"
            description={current?.emptyMessage ?? "لا تتوفر بيانات لهذه الفترة."}
          />
        )}
      </div>
    </section>
  );
}