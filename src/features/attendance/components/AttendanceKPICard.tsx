"use client";

import * as React from "react";
import { cn } from "@/shared/utils/class-names";

const kpiTones: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
  "نسبة الحضور": { bg: "bg-[#d8e6cf]", text: "text-[#3d6b35]", icon: React.createElement("span", { className: "size-4" }, "✓") },
  "نسبة الغياب": { bg: "bg-[#fbeaea]", text: "text-[#8f2d2d]", icon: React.createElement("span", { className: "size-4" }, "⚠") },
  "الحصص المنعقدة": { bg: "bg-[#e3f2fd]", text: "text-[#1d4ed8]", icon: React.createElement("span", { className: "size-4" }, "📅") },
  "حصص لم يُسجل حضورها": { bg: "bg-[#fffbeb]", text: "text-[#8a6d1b]", icon: React.createElement("span", { className: "size-4" }, "⏳") },
};

export interface AttendanceKPICardProps {
  label: string;
  value: string | number;
  note: string;
  tone: keyof typeof kpiTones;
  href?: string;
}

export function AttendanceKPICard({ label, value, note, tone, href }: AttendanceKPICardProps) {
  const style = kpiTones[tone] ?? kpiTones["نسبة الحضور"];
  return href ? (
    <a
      href={href}
      className={cn("soft-card p-3 sm:p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", style.bg)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", style.text)}>{style.icon}</span>
      </div>
      <p className="mb-1 mt-2 break-words text-xl font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted-foreground">{note}</p>
    </a>
  ) : (
    <div className={cn("soft-card p-3 sm:p-4", style.bg)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", style.text)}>{style.icon}</span>
      </div>
      <p className="mb-1 mt-2 break-words text-xl font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted-foreground">{note}</p>
    </div>
  );
}