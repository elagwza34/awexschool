import { clearCatalogCache } from "@/features/catalog/catalog-admin-actions";
import { Button } from "@/shared/components/ui/button";
import { DashboardDateFilter } from "./dashboard-date-filter";
import type { RangeKey } from "./types";

export function DashboardHeader({ range }: { range: RangeKey }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold leading-tight sm:text-[28px]">
          نظرة عامة على المنصة
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          مرحبًا بك في لوحة تحكم LiveSchool
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form action={clearCatalogCache} className="inline-flex items-center">
          <Button type="submit" variant="outline" size="sm" className="min-h-10">مسح الكاش</Button>
        </form>
        <DashboardDateFilter range={range} />
      </div>
    </header>
  );
}