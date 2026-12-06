import { AlertTriangle } from "lucide-react";

export function DashboardErrorState({
  title = "تعذر تحميل البيانات",
  description = "حدث خطأ أثناء جلب البيانات. حاول تحديث الصفحة.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-[#f3d9c2] bg-[#fdf6ef] px-4 py-3 text-sm text-[#86521f]"
    >
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-xs">{description}</p>
      </div>
    </div>
  );
}