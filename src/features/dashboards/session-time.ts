const cairo = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function cairoSessionInput(date: Date) {
  return cairo.format(date).replace(" ", "T");
}

export function parseCairoSessionStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const utc = Date.parse(value + ":00Z");
  if (!Number.isFinite(utc)) return null;
  const candidates = [2, 3].map((offset) => new Date(utc - offset * 3600000))
    .filter((date) => cairoSessionInput(date) === value);
  return candidates.length === 1 ? candidates[0].toISOString() : null;
}

const operationTime = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::([0-5]\d)(?:\.(\d{1,6}))?)?(Z|[+-]\d{2}:\d{2})?$/;

export function cairoOperationInput(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const seconds = date.toISOString().slice(17, 23).replace(/\.?0+$/, "");
  return cairoSessionInput(date) + (Number(seconds) ? ":" + seconds : "");
}

export function parseOperationTime(value: string, original = "") {
  const parts = operationTime.exec(value);
  if (!parts) return null;
  const [, minute, seconds = "00", fraction = "", zone] = parts;
  const utcMinute = new Date(minute + ":00Z");
  if (!Number.isFinite(utcMinute.getTime()) || !utcMinute.toISOString().startsWith(minute)) return null;
  if (zone) return Number.isFinite(Date.parse(value)) ? value : null;
  if (operationTime.exec(original)?.[4] && cairoOperationInput(original) === value) return original;
  const start = parseCairoSessionStart(minute);
  return start ? start.slice(0, 17) + seconds + (fraction ? "." + fraction : ".000") + "Z" : null;
}
