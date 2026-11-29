export type FinancePosting = {
  id: number;
  course: string;
  group_id: string | null;
  kind: string;
  currency: string;
  amount_minor: string;
  posted_at: string;
};

function textCell(value: string | null) {
  const text = value ?? "";
  const beginsWithFormula = /^[\s\p{Cf}]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text);
  return `"${beginsWithFormula ? "'" : ""}${text.replaceAll('"', '""')}"`;
}

export function financeTransactionsCsv(rows: FinancePosting[]) {
  const header = "id,course,group,kind,currency,minor_units,posted_at";
  const lines = rows.map((row) => {
    if (!/^-?\d+$/.test(row.amount_minor) || !Number.isSafeInteger(row.id) || row.id < 0) {
      throw new Error("Invalid finance posting");
    }
    return [row.id, textCell(row.course), textCell(row.group_id), textCell(row.kind),
      textCell(row.currency), row.amount_minor, textCell(row.posted_at)].join(",");
  });
  return "\uFEFF" + [header, ...lines, ""].join("\r\n");
}

function dateBound(value: string | undefined, fallback: number | null) {
  if (value === undefined) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value)
    ? timestamp : null;
}

export function financeReportRange(start: string | undefined, end: string | undefined, clock: number | null) {
  const now = clock !== null && Number.isFinite(clock) && clock > 0 ? clock : null;
  const from = dateBound(start, now === null ? null : now - 30 * 86_400_000);
  const until = dateBound(end, now === null ? null : now + 86_400_000);
  if (from === null || until === null || from >= until) return null;
  return { from: new Date(from).toISOString(), until: new Date(until).toISOString() };
}
