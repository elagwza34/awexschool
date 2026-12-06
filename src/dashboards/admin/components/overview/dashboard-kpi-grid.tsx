import { DashboardKpiCard } from "./dashboard-kpi-card";
import type { KpiCard } from "./types";

export function DashboardKpiGrid({ cards }: { cards: KpiCard[] }) {
  return (
    <section aria-label="المؤشرات الرئيسية">
      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <li key={card.id} className="min-w-0">
            <DashboardKpiCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}