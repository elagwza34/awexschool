"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";

type Response = string | number[];
type Question = { number: number; kind: string; prompt: string; options: string[]; points: number; response: Response | null; sequence: number | null };
export type Attempt = { id: string; title: string; instructions: string; deadline: string; server_time: string; submitted_at: string | null; questions: Question[] };
type Answer = { response: Response; sequence: number };

export function ExamAttempt({ initial }: { initial: Attempt }) {
  const [attempt, setAttempt] = useState(initial);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>(() => Object.fromEntries(
    initial.questions.filter((q) => q.response !== null).map((q) => [q.number, { response: q.response as Response, sequence: q.sequence ?? 0 }]),
  ));
  const [remaining, setRemaining] = useState(Math.max(0, Date.parse(initial.deadline) - Date.parse(initial.server_time)));
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(new Map<number, Answer>());
  const end = useRef<number | null>(null);
  const clock = useCallback((value: Attempt) => {
    end.current = performance.now() + Math.max(0, Date.parse(value.deadline) - Date.parse(value.server_time));
  }, []);

  const flush = useCallback(async () => {
    const client = createClient();
    for (const [number, answer] of pending.current) {
      const result = await client.rpc("exam_save_answer", {
        p_attempt: initial.id, p_ordinal: number, p_sequence: answer.sequence, p_response: answer.response,
      });
      if (result.error || result.data !== true) {
        setStatus("تعذّر حفظ بعض الإجابات. تحقق من الاتصال والوقت المتبقي.");
        return false;
      }
      if (pending.current.get(number) === answer) pending.current.delete(number);
    }
    if (!pending.current.size) setStatus("تم حفظ الإجابات.");
    return pending.current.size === 0;
  }, [initial.id]);

  const sync = useCallback(async () => {
    const result = await createClient().rpc("exam_attempt_view", { p_attempt: initial.id });
    if (result.error || !result.data) return;
    const current = result.data as Attempt;
    setAttempt(current);
    clock(current);
    setAnswers((saved) => {
      const merged = { ...saved };
      for (const q of current.questions) {
        if (q.response !== null && (q.sequence ?? 0) > (merged[q.number]?.sequence ?? 0) && !pending.current.has(q.number))
          merged[q.number] = { response: q.response, sequence: q.sequence ?? 0 };
      }
      return merged;
    });
  }, [clock, initial.id]);

  const submit = useCallback(async (expired: boolean) => {
    setSubmitting(true);
    if (!expired && !await flush()) { setSubmitting(false); return; }
    const result = expired
      ? await createClient().rpc("exam_expire", { p_attempt: initial.id })
      : await createClient().rpc("exam_submit", { p_attempt: initial.id });
    setSubmitting(false);
    if (result.error) { setStatus("لم يكتمل التسليم. حاول مرة أخرى."); return; }
    if (result.data) setAttempt((current) => ({ ...current, submitted_at: result.data }));
    else if (expired) await sync();
  }, [flush, initial.id, sync]);

  useEffect(() => {
    clock(initial);
    const tick = window.setInterval(() => setRemaining(Math.max(0, (end.current ?? performance.now()) - performance.now())), 400);
    const reconcile = () => {
      if (!document.hidden) void sync().then(() => { if (pending.current.size) void flush(); });
    };
    reconcile();
    window.addEventListener("online", reconcile);
    document.addEventListener("visibilitychange", reconcile);
    const periodic = window.setInterval(reconcile, 15000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(periodic);
      window.removeEventListener("online", reconcile);
      document.removeEventListener("visibilitychange", reconcile);
    };
  }, [clock, flush, initial, sync]);

  useEffect(() => {
    if (!attempt.submitted_at && remaining === 0) {
      const timer = window.setTimeout(() => void submit(true), 500);
      return () => window.clearTimeout(timer);
    }
  }, [attempt.submitted_at, remaining, submit]);

  const hasTime = remaining > 0;
  useEffect(() => {
    const timer = window.setTimeout(() => { if (pending.current.size && hasTime && !attempt.submitted_at) void flush(); }, 300);
    return () => window.clearTimeout(timer);
  }, [answers, attempt.submitted_at, flush, hasTime]);

  const q = attempt.questions[questionIndex];
  const answer = q && answers[q.number]?.response;
  const selected = Array.isArray(answer) ? answer : [];
  const locked = Boolean(attempt.submitted_at) || remaining === 0 || submitting;

  function change(response: Response) {
    const updated = { response, sequence: Math.max(answers[q.number]?.sequence ?? 0, pending.current.get(q.number)?.sequence ?? 0) + 1 };
    pending.current.set(q.number, updated);
    setAnswers((current) => ({ ...current, [q.number]: updated }));
    setStatus("جاري حفظ الإجابة...");
  }

  return <section className="soft-card space-y-4 p-4" dir="rtl">
    <Link className="inline-flex min-h-11 items-center text-primary underline" href="/exams">كل الاختبارات</Link>
    <h1 className="text-xl font-bold">{attempt.title}</h1>
    <p className="whitespace-pre-wrap">{attempt.instructions}</p>
    {attempt.submitted_at ? <p role="status">تم تسليم الاختبار.</p> : <>
      <p>الوقت المتبقي: <bdi>{Math.floor(remaining / 60000)}:{String(Math.floor(remaining / 1000) % 60).padStart(2, "0")}</bdi></p>
      <nav aria-label="أسئلة الاختبار" className="flex flex-wrap gap-2">{attempt.questions.map((item, index) => <button type="button" key={item.number} aria-current={index === questionIndex ? "step" : undefined} className="min-h-11 min-w-11 rounded border" onClick={() => setQuestionIndex(index)}>{item.number}</button>)}</nav>
      {q && <fieldset className="grid gap-2" disabled={locked}>
        <legend className="mb-2 font-semibold">{q.prompt}</legend>
        {q.options.length ? q.options.map((option, index) => <label key={index} className="flex min-h-11 items-center gap-2">
          <input name={`question-${q.number}`} type={q.kind === "multiple" ? "checkbox" : "radio"} checked={selected.includes(index)}
            onChange={() => change(q.kind !== "multiple" ? [index] : selected.includes(index) ? selected.filter((item) => item !== index) : [...selected, index])} />
          {option}
        </label>) : <label className="grid gap-2">الإجابة<textarea className="field min-h-28" maxLength={4500} value={typeof answer === "string" ? answer : ""} onChange={(event) => change(event.target.value)} /></label>}
      </fieldset>}
      <button type="button" className="min-h-11 rounded bg-primary px-4 text-primary-foreground" disabled={submitting} onClick={() => void submit(remaining === 0)}>تسليم نهائي</button>
      <p role="status">{status}</p>
    </>}
  </section>;
}
