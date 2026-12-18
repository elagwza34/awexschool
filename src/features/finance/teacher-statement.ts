export type Entry = {
  id: string; course: string; group: string | null; session: string | null;
  approved: string | null; reserved: string | null; paid: string | null;
  amount: string; payout: string | null;
  adjustments?: {at:string;before:string;after:string}[] | null;
};

export function earningState(entry: Entry) {
  return entry.paid ? "paid" : entry.reserved ? "reserved" : entry.approved ? "available" : "pending";
}

export function statementTotals(entries: Entry[]) {
  const totals = { pending: BigInt(0), reserved: BigInt(0), paid: BigInt(0), available: BigInt(0) };
  for (const entry of entries) {
    const state = earningState(entry);
    const amount = state === "reserved" || state === "paid" ? entry.payout : entry.amount;
    if (!amount || !/^\d+$/.test(amount)) return null;
    totals[state] += BigInt(amount);
  }
  return totals;
}

const cairoMonth = new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",timeZone:"Africa/Cairo"});

export function statementMonth(entries: Entry[], now: Date) {
  const month = cairoMonth.format(now);
  const current = (stamp: string | null) => stamp && cairoMonth.format(new Date(stamp)) === month;
  let approved = BigInt(0), paid = BigInt(0), adjustments = BigInt(0);
  for (const entry of entries) {
    if (current(entry.approved)) approved += BigInt(entry.adjustments?.[0]?.before ?? entry.amount);
    if (current(entry.paid) && entry.payout) paid += BigInt(entry.payout);
    for (const change of entry.adjustments ?? []) {
      if (current(change.at)) adjustments += BigInt(change.after)-BigInt(change.before);
    }
  }
  return {approved,paid,adjustments};
}

export function statementCsv(entries: Entry[]) {
  const field = (value: unknown) => {
    const text = String(value ?? "");
    const safe = /^[\s\p{Cf}]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  return "\uFEFF" + [
    ["المقرر","المجموعة","الحصة","المبلغ بالقروش","تاريخ الاعتماد","تاريخ الحجز","تاريخ الصرف","مبلغ الحجز أو الصرف بالقروش","تعديلات الاسترداد بالقروش"],
    ...entries.map(e => [e.course,e.group,e.session,e.amount,e.approved,e.reserved,e.paid,e.payout,e.adjustments?.map(a=>a.at+" "+a.before+" → "+a.after).join(" | ")]),
  ].map(row => row.map(field).join(",")).join("\r\n");
}
