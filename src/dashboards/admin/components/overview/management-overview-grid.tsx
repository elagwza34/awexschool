import { ManagementOverviewCard } from "./management-overview-card";
import type { ManagementCard } from "./types";

export function ManagementOverviewGrid({ cards }: { cards: ManagementCard[] }) {
  return (
    <section aria-label="إدارة المنصة">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <li key={card.id} className="min-w-0">
            <ManagementOverviewCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}