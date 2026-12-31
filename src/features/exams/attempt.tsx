"use client";

import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Response = string | number[];
type Question = { number: number; kind: string; prompt: string; options: string[]; points: number; response: Response | null; sequence: number | null };
export type Attempt = { id: string; title: string; instructions: string; deadline: string; server_time: string; submitted_at: string | null; questions: Question[] };
type Answer = { response: Response; sequence: number };
type SavedAnswer = { sequence: number; response: Response; saved: boolean };

export function ExamAttempt({ initial }: { initial: Attempt }) {
  const attemptIdRef = useRef(initial.id);
  const deadlineRef = useRef(Math.max(0, Date.parse(initial.deadline) - Date.parse(initial.server_time)));
  const mountedRef = useRef(true);
  const submissionRef = useRef(false);

  const [attempt, setAttempt] = useState(initial);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, SavedAnswer>>(() => Object.fromEntries(
    initial.questions.filter((q) => q.response !== null).map((q) => [q.number, { response: q.response as Response, sequence: q.sequence ?? 0, saved: true }]),
  ));
  const initialDeadline = Math.max(0, Date.parse(initial.deadline) - Date.parse(initial.server_time));
  const [remaining, setRemaining] = useState(initialDeadline);
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(new Map<number, Answer>());
  const end = useRef<number | null>(null);

  const clock = useCallback((value: Attempt) => {
    end.current = performance.now() + Math.max(0, Date.parse(value.deadline) - Date.parse(value.server_time));
    deadlineRef.current = Math.max(0, Date.parse(value.deadline) - Date.parse(value.server_time));
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (pending.current.size === 0) return true;
    const client = createClient();
    const snapshot = [...pending.current.entries()];
    for (const [number, answer] of snapshot) {
      const currentPending = pending.current.get(number);
      if (!currentPending || currentPending.sequence !== answer.sequence) continue;
      const result = await client.rpc("exam_save_answer", {
        p_attempt: attemptIdRef.current, p_ordinal: number, p_sequence: answer.sequence, p_response: answer.response,
      });
      if (result.error || result.data !== true) {
        if (!mountedRef.current) return false;
        setStatus("تعذّر حفظ بعض الإجابات. تحقق من الاتصال والوقت المتبقي.");
        return false;
      }
      if (pending.current.get(number) === answer) pending.current.delete(number);
      if (!mountedRef.current) return false;
      setAnswers((current) => {
        const entry = current[number];
        if (entry && entry.sequence === answer.sequence) {
          return { ...current, [number]: { ...entry, saved: true } };
        }
        return current;
      });
    }
    if (!mountedRef.current) return false;
    if (!pending.current.size) setStatus("تم حفظ الإجابات.");
    return pending.current.size === 0;
  }, []);

  const sync = useCallback(async (): Promise<void> => {
    const result = await createClient().rpc("exam_attempt_view", { p_attempt: attemptIdRef.current });
    if (result.error || !result.data || !mountedRef.current) return;
    const current = result.data as Attempt;
    setAttempt(current);
    clock(current);
    setAnswers((saved) => {
      const merged = { ...saved };
      for (const q of current.questions) {
        if (q.response !== null && !pending.current.has(q.number)) {
          const serverSeq = q.sequence ?? 0;
          const local = merged[q.number];
          if (!local || local.saved && serverSeq > local.sequence || !local.saved && serverSeq > local.sequence) {
            merged[q.number] = { response: q.response, sequence: serverSeq, saved: true };
          }
        }
      }
      return merged;
    });
  }, [clock]);

  const submit = useCallback(async (expired: boolean): Promise<void> => {
    if (submissionRef.current) return;
    submissionRef.current = true;
    setSubmitting(true);

    try {
      if (pending.current.size > 0 && !(await flush()) && !expired) {
        submissionRef.current = false;
        if (mountedRef.current) setSubmitting(false);
        return;
      }

      const result = expired
        ? await createClient().rpc("exam_expire", { p_attempt: attemptIdRef.current })
        : await createClient().rpc("exam_submit", { p_attempt: attemptIdRef.current });

      if (!mountedRef.current) return;
      setSubmitting(false);

      if (result.error) {
        setStatus("لم يكتمل التسليم. حاول مرة أخرى.");
        submissionRef.current = false;
        return;
      }
      if (result.data) {
        setAttempt((current) => ({ ...current, submitted_at: result.data }));
        setStatus("تم تسليم الاختبار.");
      } else if (expired) {
        await sync();
        setStatus("انتهى الوقت. جاري مزامنة حالته.");
      }
    } catch {
      if (!mountedRef.current) return;
      setSubmitting(false);
      setStatus("حدث خطأ أثناء التسليم. حاول مرة أخرى.");
      submissionRef.current = false;
    }
  }, [flush, sync]);

  useEffect(() => {
    mountedRef.current = true;
    clock(initial);
    setRemaining(deadlineRef.current);

    const tick = window.setInterval(() => {
      if (!mountedRef.current) return;
      setRemaining(Math.max(0, (end.current ?? performance.now()) - performance.now()));
    }, 400);

    let reconciling = false;
    const reconcile = async () => {
      if (reconciling || document.hidden || !mountedRef.current) return;
      reconciling = true;
      try {
        await sync();
        if (pending.current.size && mountedRef.current) await flush();
      } finally {
        reconciling = false;
      }
    };

    reconcile();
    window.addEventListener("online", reconcile);
    document.addEventListener("visibilitychange", reconcile);
    const periodic = window.setInterval(reconcile, 15000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(tick);
      window.clearInterval(periodic);
      window.removeEventListener("online", reconcile);
      document.removeEventListener("visibilitychange", reconcile);
    };
  }, [clock, sync, flush, initial]);

  useEffect(() => {
    if (attempt.submitted_at || remaining > 0 || submissionRef.current) return;
    const timer = window.setTimeout(() => void submit(true), 500);
    return () => window.clearTimeout(timer);
  }, [attempt.submitted_at, remaining, submit]);

  useEffect(() => {
    if (attempt.submitted_at || pending.current.size === 0 || remaining <= 0) return;
    const timer = window.setTimeout(() => {
      if (mountedRef.current) void flush();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [remaining, attempt.submitted_at, flush]);

  const q = attempt.questions[questionIndex];
  const answer = q && answers[q.number];
  const responseValue = answer ? answer.response : null;
  const selected = Array.isArray(responseValue) ? responseValue : [];
  const locked = Boolean(attempt.submitted_at) || remaining === 0 || submitting;

  function change(response: Response) {
    const currentPending = pending.current.get(q.number);
    const localSeq = answers[q.number]?.sequence ?? 0;
    const pendingSeq = currentPending?.sequence ?? 0;
    const baseSeq = Math.max(localSeq, pendingSeq);
    const updated = { response, sequence: baseSeq + 1 };
    pending.current.set(q.number, updated);
    setAnswers((current) => ({ ...current, [q.number]: { ...updated, saved: false } }));
    setStatus("جاري حفظ الإجابة...");
  }

  return <section className="soft-card space-y-4 p-4" dir="rtl">
    <Link className="inline-flex min-h-11 items-center text-primary underline" href="/exams">العودة إلى الاختبارات والنتائج</Link>
    <h1 className="text-xl font-bold">{attempt.title}</h1>
    <p className="whitespace-pre-wrap">{attempt.instructions}</p>
    {attempt.submitted_at ? <p role="status">تم تسليم الاختبار.</p> : <>
      <p>الوقت المتبقي: <bdi>{Math.floor(remaining / 60000)}:{String(Math.floor(remaining / 1000) % 60).padStart(2, "0")}</bdi></p>
      <ScrollableTabs aria-label="أسئلة الاختبار" className="gap-2">{attempt.questions.map((item, index) => <button type="button" key={item.number} aria-current={index === questionIndex ? "step" : undefined} className="min-h-11 min-w-11 rounded border aria-current:bg-primary aria-current:text-white" onClick={() => setQuestionIndex(index)}>{item.number}</button>)}</ScrollableTabs>
      {q && <fieldset className="grid gap-2" disabled={locked}>
        <legend className="mb-2 font-semibold">{q.prompt}</legend>
        {q.options.length ? q.options.map((option, index) => <label key={index} className="flex min-h-11 items-center gap-2">
          <input name={`question-${q.number}`} type={q.kind === "multiple" ? "checkbox" : "radio"} checked={selected.includes(index)}
            onChange={() => change(q.kind !== "multiple" ? [index] : selected.includes(index) ? selected.filter((item) => item !== index) : [...selected, index])} />
          {option}
        </label>) : <label className="grid gap-2">الإجابة<textarea className="field min-h-28" maxLength={4500} value={typeof responseValue === "string" ? responseValue : ""} onChange={(event) => change(event.target.value)} /></label>}
      </fieldset>}
      <button type="button" className="min-h-11 rounded bg-primary px-4 text-primary-foreground" disabled={submitting} onClick={() => void submit(remaining === 0)}>تسليم نهائي</button>
      <p role="status">{status}</p>
    </>}
  </section>;
}
