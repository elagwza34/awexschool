"use client";

import { useState } from "react";
import { egpMinor } from "@/features/finance/money";

type Props = {
  sessions: { id: string; title: string; starts: string }[];
  unit: string;
  action: (form: FormData) => Promise<void>;
};

export function SessionSelection({ sessions, unit, action }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const dates = new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short",
  });
  const ids = sessions.filter(session => selected.includes(session.id));
  return <form action={action}>
    <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="font-bold">حجز حصص التقوية</legend>
      <p>سعر الحصة <bdi>{egpMinor(unit)}</bdi> · المواعيد بتوقيت القاهرة</p>
      {sessions.map(({ id, title, starts }) => <label key={id} className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="session" value={id} checked={selected.includes(id)}
          onChange={event => setSelected(event.target.checked ? [...selected, id] : selected.filter(x => x !== id))} />
        {title} · {dates.format(new Date(starts))}
      </label>)}
      <output>الإجمالي <bdi>{egpMinor(BigInt(unit) * BigInt(ids.length))}</bdi></output>
      <p>تأكيد الاختيار ينشئ طلب دفع. يلزم اعتماد التحصيل قبل الدخول.</p>
      <button disabled={!ids.length} className="min-h-11 rounded-lg bg-primary text-white disabled:opacity-50">
        تأكيد الاختيار والانتقال للدفع
      </button>
    </fieldset>
  </form>;
}
