"use client";

export function PrintReport() {
  return <button type="button" className="min-h-11 underline print:hidden" onClick={() => window.print()}>
    طباعة التقرير
  </button>;
}
