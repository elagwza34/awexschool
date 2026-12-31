import { FilterForm } from "@/shared/components/ui/responsive-filters";
import { CalendarRange } from "lucide-react";
import type { RangeKey } from "./types";

const options: { value: RangeKey; label: string }[] = [
  { value: "7", label: "آخر 7 أيام" },
  { value: "30", label: "آخر 30 يومًا" },
  { value: "90", label: "آخر 90 يومًا" },
];

export function DashboardDateFilter({ range }: { range: RangeKey }) {
  return (
    <FilterForm keys={["range"]}
      action="/admin"
      method="get"
      className="flex items-center gap-2 print:hidden"
      role="search"
      aria-label="تصفية الفترة الزمنية"
    >
      <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <CalendarRange aria-hidden="true" className="size-4 text-primary" />
        <span className="sr-only">الفترة الزمنية</span>
        <select
          name="range"
          defaultValue={range}
          className="min-h-9 rounded-md border border-input bg-white px-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="min-h-9 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-[#174735] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        تطبيق
      </button>
    </FilterForm>
  );
}