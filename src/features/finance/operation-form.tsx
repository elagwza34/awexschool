"use client";

import { useActionState, type ReactNode } from "react";
import { runFinance } from "./actions";

export function FinanceOperationForm({ children }: { children: ReactNode }) {
  const [result, action, pending] = useActionState(runFinance, null);
  return <form action={action}>
    <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2" disabled={pending}>
      {children}
    </fieldset>
    {result?.ok && <p role="status">تمت معالجة العملية. {result.id && <bdi>{result.id}</bdi>}</p>}
    {result?.ok === false && (result.unchanged
      ? <p role="status">لم تتغير حالة السجل.</p>
      : <p role="alert">تعذّر إكمال الطلب. تحقق من البيانات والصلاحيات.</p>)}
  </form>;
}
