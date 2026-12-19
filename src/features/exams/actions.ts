"use server";

import { examId } from "./access";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { parseOperationTime } from "@/features/sessions/session-time";

export async function beginExam(form: FormData) {
  const account = await getAccount();
  const client = await sessionClient(true);
  const exam = form.get("exam");
  if (!account?.roles.includes("student") || !client || typeof exam !== "string" || !examId.test(exam)) redirect("/exams?error=start");
  const result = await client.rpc("exam_begin", { p_exam: exam });
  if (result.error || typeof result.data !== "string" || !examId.test(result.data)) redirect("/exams?error=start");
  redirect(`/exams/${result.data}`);
}

function value(form: FormData, key: string) {
  const entry = form.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

function uuid(raw: string) {
  return /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(raw) ? raw : null;
}

export async function manageExam(form: FormData) {
  const account = await getAccount();
  const client = await sessionClient(true);
  if (!account || !client) redirect("/login?next=%2Fexam-management");
  const teaching=value(form,"portal")==="teacher";
  if (teaching ? !account.roles.includes("teacher")||!["bank","save","grade"].includes(value(form,"operation"))
    : !account.roles.some(role => role === "admin" || role === "manager")) redirect("/account");
  const version = uuid(value(form,"version"));
  const attempt = uuid(value(form,"attempt"));
  const query = new URLSearchParams();
  const groupContext=uuid(value(form,"group"));
  if(teaching){
    query.set("assess","1");
    if(groupContext) query.set("group",groupContext);
  }
  if (version) query.set("version",version);
  if (attempt) query.set("attempt",attempt);
  let success = false;
  try {
    switch (value(form,"operation")) {
      case "save": {
        const [course, group] = value(form,"scope").split(":");
        if (!uuid(course)||teaching&&(!uuid(group??"")||groupContext&&group!==groupContext)) break;
        const opens = parseOperationTime(value(form,"opens_at"), value(form,"original_opens_at"));
        const closes = parseOperationTime(value(form,"closes_at"), value(form,"original_closes_at"));
        if (!opens || !closes) break;
        const result = await client.rpc("exam_save_draft", {
          p_exam: uuid(value(form,"exam")), p_course: course, p_group: uuid(group ?? ""),
          p_settings: {
            grading_policy: value(form,"grading_policy")||"highest",
            title: value(form,"title"), instructions: value(form,"instructions"),
            opens_at: opens, closes_at: closes,
            duration_seconds: Number(value(form,"duration")) * 60,
            attempt_limit: Number(value(form,"limit")), pass_percent: Number(value(form,"pass")),
          },
          p_questions: JSON.parse(value(form,"questions")),
        });
        success = !result.error;
        if (success) query.set("version",result.data);
        break;
      }
      case "transition":
        success = !!version && !(await client.rpc("exam_transition", { p_version:version, p_state:value(form,"state") })).error;
        break;
      case "grade":
        success = !!attempt && value(form,"points") !== "" && !(await client.rpc("exam_grade_question", {
          p_attempt:attempt, p_ordinal:Number(value(form,"ordinal")), p_points:Number(value(form,"points")),
          p_feedback:value(form,"feedback") || null, p_reason:value(form,"reason") || null,
        })).error;
        break;
      case "release":
        success = !!attempt && !(await client.rpc("exam_release", { p_attempt:attempt })).error;
        break;
      case "release-answers":
        success = !(await client.rpc("exam_release_answers", { p_exam:uuid(value(form,"exam")), p_reason:value(form,"reason") })).error;
        break;
      case "bank":
        success = !(await client.rpc("exam_bank", { p_title:(teaching?value(form,"category")+" · ":"")+value(form,"title"), p_questions:JSON.parse(value(form,"questions")) })).error;
        break;
      case "scope":
        success = !(await client.rpc("exam_set_scope", {
          p_actor:uuid(value(form,"actor")), p_course:uuid(value(form,"course")), p_role:value(form,"role"),
          p_grant:value(form,"grant")==="yes", p_reason:value(form,"reason"),
        })).error;
        break;
      case "accommodate": {
        const rawDeadline = value(form,"deadline");
        const deadline = rawDeadline ? parseOperationTime(rawDeadline) : null;
        if (rawDeadline && !deadline) break;
        success = !(await client.rpc("exam_accommodate", {
          p_exam:uuid(value(form,"exam")), p_student:uuid(value(form,"student")), p_attempt:attempt,
          p_extra:value(form,"extra") ? Number(value(form,"extra")) : null,
          p_deadline:deadline, p_reason:value(form,"reason"),
        })).error;
        break;
      }
    }
  } catch {
    success = false;
  }
  query.set("status",success ? "saved" : "failed");
  redirect((teaching?"/teacher/assignments?":"/exam-management?")+query.toString());
}
