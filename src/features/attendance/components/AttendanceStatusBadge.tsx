"use client";

import { cn } from "@/shared/utils/class-names";

const statusStyles: Record<string, { bg: string; text: string; border: string }> = {
  present: { bg: "bg-[#d8e6cf]/60", text: "text-[#3d6b35]", border: "border-[#b7d4a8]" },
  absent: { bg: "bg-[#fbeaea]/60", text: "text-[#8f2d2d]", border: "border-[#e7bdbc]" },
  late: { bg: "bg-[#fffbeb]/60", text: "text-[#8a6d1b]", border: "border-[#e8d9a8]" },
  excused: { bg: "bg-[#e3f2fd]/60", text: "text-[#1d4ed8]", border: "border-[#bfdbf7]" },
  unmarked: { bg: "bg-[#f1f1f1]/60", text: "text-[#6b6b6b]", border: "border-[#d4d4d4]" },
  not_started: { bg: "bg-[#f1f1f1]/60", text: "text-[#6b6b6b]", border: "border-[#d4d4d4]" },
  awaiting: { bg: "bg-[#fffbeb]/60", text: "text-[#8a6d1b]", border: "border-[#e8d9a8]" },
  in_progress: { bg: "bg-[#e3f2fd]/60", text: "text-[#1d4ed8]", border: "border-[#bfdbf7]" },
  completed: { bg: "bg-[#d8e6cf]/60", text: "text-[#3d6b35]", border: "border-[#b7d4a8]" },
  needs_review: { bg: "bg-[#fbeaea]/60", text: "text-[#8f2d2d]", border: "border-[#e7bdbc]" },
  closed: { bg: "bg-[#e7e7e7]/60", text: "text-[#4d4d4d]", border: "border-[#c9c9c9]" },
};

export interface AttendanceStatusBadgeProps {
  status: string;
  className?: string;
}

export function AttendanceStatusBadge({ status, className }: AttendanceStatusBadgeProps) {
  const style = statusStyles[status] ?? statusStyles["unmarked"];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap",
        style.bg,
        style.text,
        style.border,
        className,
      )}
    >
      {statusLabel(status)}
    </span>
  );
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    present: "حاضر",
    absent: "غائب",
    late: "متأخر",
    excused: "معذر",
    unmarked: "غير مسجل",
    not_started: "لم يبدأ",
    awaiting: "بانتظار التسجيل",
    in_progress: "جارٍ التسجيل",
    completed: "مكتمل",
    needs_review: "يحتاج مراجعة",
    closed: "مغلق",
  };
  return labels[status] ?? status;
}