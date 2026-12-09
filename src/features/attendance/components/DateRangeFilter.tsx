"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/shared/utils/class-names";
import { Button } from "@/shared/components/ui/button";

export type AttendancePeriod = "today" | "last7" | "last30" | "custom";

export interface DateRangeFilterProps {
  period: AttendancePeriod;
  onPeriodChange: (period: AttendancePeriod) => void;
  from?: string;
  to?: string;
  onRangeChange?: (from: string, to: string) => void;
}

const periodOptions: Array<{ value: AttendancePeriod; label: string }> = [
  { value: "today", label: "اليوم" },
  { value: "last7", label: "آخر 7 أيام" },
  { value: "last30", label: "آخر 30 يومًا" },
  { value: "custom", label: "فترة مخصصة" },
];

export function DateRangeFilter({
  period,
  onPeriodChange,
  from,
  to,
  onRangeChange,
}: DateRangeFilterProps) {
  const [customFrom, setCustomFrom] = useState(from ?? "");
  const [customTo, setCustomTo] = useState(to ?? "");

  return (
    <section className="soft-card p-4 mb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-muted-foreground">نطاق التاريخ</label>
          <div className="flex gap-1">
            {periodOptions.map((opt) => (
              <Button
                key={opt.value}
                variant={period === opt.value ? "default" : "outline"}
                size="sm"
                onClick={() => onPeriodChange(opt.value)}
                className="text-xs whitespace-nowrap"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {period === "custom" && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-muted-foreground">من</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="field text-sm min-h-10 w-32"
              onBlur={() => onRangeChange?.(customFrom, customTo)}
            />
            <label className="text-xs font-semibold text-muted-foreground">إلى</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="field text-sm min-h-10 w-32"
              onBlur={() => onRangeChange?.(customFrom, customTo)}
            />
          </div>
        )}
      </div>
    </section>
  );
}