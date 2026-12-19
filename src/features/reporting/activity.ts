export type ActivityRow = { day: string; metric: string; amount: string };

const dayMs = 86_400_000;

function parseDay(value: string | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null;
}

function dayAt(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function reportingPeriod(from: string | undefined, until: string | undefined, today: string) {
  const end = until === undefined ? parseDay(today) : parseDay(until);
  const start = from === undefined && end !== null ? end - 30 * dayMs : parseDay(from);
  if (start === null || end === null || start >= end || end - start > 93 * dayMs) return null;
  return { from: dayAt(start), until: dayAt(end), previousFrom: dayAt(start - (end - start)) };
}

export function activityTotals(rows: ActivityRow[]) {
  const totals = new Map<string, bigint>();
  for (const { metric, amount } of rows) {
    totals.set(metric, (totals.get(metric) ?? BigInt(0)) + BigInt(amount));
  }
  return totals;
}

export function reportingCsv(rows: ActivityRow[]): string {
  const safe = rows.filter(({ day, metric, amount }) =>
    parseDay(day) !== null && /^[a-z][a-z_-]*$/.test(metric) && /^-?\d+$/.test(amount)
  );
  return ["date,metric,value", ...safe.map(({ day, metric, amount }) => [day, metric, amount].join(","))].join("\r\n");
}

export function reportingRate(totals: Map<string, bigint>, numerator: string, denominator: string, unit = BigInt(1)) {
  const count = totals.get(denominator);
  if (!count || count < BigInt(1)) return null;
  const scaled = ((totals.get(numerator) ?? BigInt(0)) * BigInt(10000) + (count * unit) / BigInt(2)) / (count * unit);
  return `${scaled / BigInt(100)}.${String(scaled % BigInt(100)).padStart(2, "0")}%`;
}

export function reportingDashboardHref(roles: readonly string[]) {
  if (roles.some((role) => ["owner", "admin", "manager"].includes(role))) return "/reports";
  if (roles.some((role) => ["student", "parent"].includes(role))) return "/reports?domain=academic";
  if (roles.length === 1 && roles[0] === "teacher") return "/teacher";
  return "/reports?domain=operations";
}
