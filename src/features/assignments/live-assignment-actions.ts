"use server";

import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { assignmentScope, cairoDate } from "./live-assignment-access";
import { mutationOutcome } from "@/shared/utils/mutation-result";

const read = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

type AssignmentRow = { course_id: string };
type SupabaseError = { message: string; code?: string; details?: string; hint?: string } | null;
type AssignmentMaybeSingle = { data: AssignmentRow | null; error: SupabaseError };

function assignmentResult(path: string, form: FormData, assignment: string, status: "saved" | "failed") {
  const query = new URLSearchParams({ message: status });
  if (uuid.test(assignment) && form.get("selection") === assignment) query.set("assignment", assignment);
  return `${path}?${query}`;
}

export async function publishPortalAssignment(form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "admin" || r === "owner")) redirect("/account");
  const title = read(form, "title");
  const instructions = read(form, "instructions");
  const course = read(form, "course");
  const due = read(form, "due");
  const { data: courseRow, error: courseError } = await client
    .from("courses").select("id").eq("id", course).eq("status", "published").maybeSingle();
  const scopeOk = !courseError && Boolean(courseRow) && uuid.test(course);
  if (!scopeOk || title.length < 3 || title.length > 160 ||
    instructions.length < 5 || instructions.length > 5000 || (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))) {
    redirect("/admin/assignments?message=failed");
  }
  const result = await client.from("course_assignments").insert({ course_id: course, title, instructions, due_on: due || null })
    .select("id").single();
  const path = "/admin/assignments";
  redirect(`${path}?message=${mutationOutcome(result) === "saved" ? "saved" : "failed"}`);
}

export async function submitPortalAssignment(id: string, form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.includes("student")) redirect("/account");
  const response = read(form, "response");
  const [assignment, scope] = await Promise.all([
    client.from("course_assignments").select("course_id,group_id,due_on,archived_at,allow_late").eq("id", id).maybeSingle(),
    assignmentScope(client, "student", account.user.id),
  ]);
  const late=assignment.data?.due_on && !assignment.data.allow_late && assignment.data.due_on<cairoDate();
  const extensions=late?await (await sessionClient())?.rpc("homework_exception_list",{p_student:account.user.id}):null;
  const authorized=extensions?.data?.some((entry:{task:string;decision:boolean;until_day:string;due:string})=>
    entry.task===id && entry.decision && entry.due===assignment.data?.due_on && entry.until_day>=cairoDate());
  if (assignment.error || scope.error || !uuid.test(id) || !assignment.data || assignment.data.archived_at ||
      !scope.ids?.includes(assignment.data.course_id) || (late&&!authorized) ||
      !response || response.length > 10000) redirect(assignmentResult("/student/assessments", form, id, "failed"));
  if (assignment.data.group_id) {
    const membership = await client.from("group_members").select("group_id,learning_groups!inner(active,course_id)")
      .eq("student_id", account.user.id).eq("group_id", assignment.data.group_id)
      .eq("learning_groups.active", true).eq("learning_groups.course_id", assignment.data.course_id).maybeSingle();
    if (membership.error || !membership.data) redirect("/student/assessments?message=failed");
  }
  const result = await client.from("course_assignment_submissions")
    .insert({ assignment_id: id, student_id: account.user.id, response }).select("assignment_id,student_id").single();
  redirect(assignmentResult("/student/assessments", form, id, mutationOutcome(result) === "saved" ? "saved" : "failed"));
}

export async function updatePortalAssignment(assignmentId: string, form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "admin" || r === "owner")) redirect("/account");
  const path = "/admin/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  const title = read(form, "title");
  const instructions = read(form, "instructions");
  const due = read(form, "due");

  const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
  const { data: courseRow, error: courseError } = await client
    .from("courses").select("id").eq("id", ass?.data?.course_id).eq("status", "published").maybeSingle();
  const canEdit = !ass.error && !courseError && Boolean(courseRow);

  if (!canEdit || title.length < 3 || title.length > 160 ||
    instructions.length < 5 || instructions.length > 5000 || (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))) {
    redirect(`${path}?message=failed`);
  }

  const result = await client.from("course_assignments").update({ title, instructions, due_on: due || null })
    .eq("id", assignmentId).select("id").maybeSingle();
  redirect(`${path}?message=${mutationOutcome(result)}`);
}

export async function deletePortalAssignment(assignmentId: string) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "admin" || r === "owner")) redirect("/account");
  const path = "/admin/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  let canDelete = false;
  const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
  if (!ass.error && ass?.data) {
    const { data: c, error: cErr } = await client.from("courses").select("id").eq("id", ass.data.course_id).eq("status", "published").maybeSingle();
    canDelete = !cErr && Boolean(c);
  }

  if (!canDelete) redirect(`${path}?message=failed`);
  const result = await client.from("course_assignments").delete().eq("id", assignmentId).select("id").maybeSingle();
  const message = result.error?.code === "23503" ? "has-submissions" : mutationOutcome(result);
  redirect(`${path}?message=${message}`);
}

export async function archivePortalAssignment(assignmentId: string, archive: boolean) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "admin" || r === "owner")) redirect("/account");
  const path = "/admin/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  let canArchive = false;
  const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
  if (!ass.error && ass?.data) {
    const { data: c, error: cErr } = await client.from("courses").select("id").eq("id", ass.data.course_id).eq("status", "published").maybeSingle();
    canArchive = !cErr && Boolean(c);
  }

  if (!canArchive) redirect(`${path}?message=failed`);
  const result = await client.from("course_assignments")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", assignmentId).select("id").maybeSingle();
  redirect(`${path}?message=${mutationOutcome(result)}`);
}
