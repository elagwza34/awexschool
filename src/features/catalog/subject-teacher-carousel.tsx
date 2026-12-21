"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

export function SubjectTeacherCarousel({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    function update() {
      if (!el) return;
      const offset = Math.abs(el.scrollLeft);
      setEdges({ previous: offset > 1, next: offset + el.clientWidth < el.scrollWidth - 1 });
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [children]);

  function move(direction: number) {
    const el = row.current;
    const first = el?.firstElementChild;
    const second = first?.nextElementSibling;
    if (!el || !first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    el.scrollBy({ left: direction * step });
  }

  return (
    <section dir="rtl" aria-label="بطاقات مدرسو المادة" className="mb-7">
      <div className="flex min-h-10 items-center justify-between">
        <h2 className="text-xl font-bold">مدرسو المادة</h2>
        {(edges.previous || edges.next) && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label="المدرس السابق" disabled={!edges.previous} onClick={() => move(-1)}>
              <ChevronRight />
            </Button>
            <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label="المدرس التالي" disabled={!edges.next} onClick={() => move(1)}>
              <ChevronLeft />
            </Button>
          </div>
        )}
      </div>
      <div ref={row} className="mt-2 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-p-1 p-1 motion-safe:scroll-smooth [scrollbar-width:none]">
        {children}
      </div>
    </section>
  );
}
