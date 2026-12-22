"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { QuestionEditor } from "./question-editor";
import { bankProblem } from "./bank-validation";

export function BankForm({ teacher = false }: { teacher?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [version, setVersion] = useState(0);
  return <form key={version} className="mt-3 grid min-w-0 gap-2"
    onChange={() => { setError(""); setSaved(""); }}
    onSubmit={async event => {
      event.preventDefault();
      if (pending) return;
      const form = new FormData(event.currentTarget);
      const title = String(form.get("title") ?? "").trim();
      const category = String(form.get("category") ?? "").trim();
      if (!title || (teacher && !category)) return setError("أكمل الاسم والتصنيف.");
      const questions = JSON.parse(String(form.get("questions")));
      const issue = bankProblem(questions);
      if (issue) return setError(issue);
      setPending(true);
      setError("");
      try {
        const response = await fetch("/api/exam-bank", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, category, questions }), redirect: "error",
        });
        if (response.status === 413) return setError("قسّم الأسئلة إلى مجموعات أصغر.");
        const result = await response.json();
        if (!response.ok || !result.id) return setError(result.message || "لم يتأكد الحفظ.");
        setSaved(result.message);
        router.refresh();
      } catch {
        setError("انقطع الاتصال قبل تأكيد الحفظ. أسئلتك ما زالت هنا، أعد المحاولة.");
      } finally { setPending(false); }
    }}>
    <fieldset className="grid min-w-0 gap-2" disabled={pending}>
      {teacher && <label>تصنيف الأسئلة<input className="field" name="category" required maxLength={50}/></label>}
      <label>{teacher ? "اسم المجموعة في البنك" : "اسم البنك"}<input className="field" name="title" required maxLength={teacher ? 100 : 160}/></label>
      <QuestionEditor id={teacher ? "teacher-bank" : "bank-questions"} />
      <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">
        {pending ? "جارٍ الحفظ…" : teacher ? "حفظ في بنكي الخاص" : "إضافة بنك أسئلة"}
      </button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {saved && <><p role="status">{saved}</p>
      <button type="button" className="min-h-11 underline" onClick={() => {
        setSaved(""); setVersion(v => v + 1);
      }}>بدء مجموعة جديدة</button></>}
  </form>;
}
