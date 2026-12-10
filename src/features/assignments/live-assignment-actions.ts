"use server";

import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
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
  if (!client || !account?.roles.some((r) => r === "teacher" || r === "admin" || r === "owner")) redirect("/account");
  const title = read(form, "title");
  const instructions = read(form, "instructions");
  const course = read(form, "course");
  const due = read(form, "due");
  const isTeacher = account.roles.includes("teacher");
  let scopeOk = false;
  if (isTeacher) {
    const scope = await assignmentScope(client, "teacher", account.user.id);
    scopeOk = !scope.error && uuid.test(course) && Boolean(scope.ids?.includes(course));
  } else {
    const { data: courseRow, error: courseError } = await client
      .from("courses").select("id").eq("id", course).eq("status", "published").maybeSingle();
    scopeOk = !courseError && Boolean(courseRow) && uuid.test(course);
  }
  if (!scopeOk || title.length < 3 || title.length > 160 ||
    instructions.length < 5 || instructions.length > 5000 || (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))) {
    const path = isTeacher ? "/teacher/assignments" : "/admin/assignments";
    redirect(`${path}?message=failed`);
  }
  const result = await client.from("course_assignments").insert({ course_id: course, title, instructions, due_on: due || null })
    .select("id").single();
  const path = isTeacher ? "/teacher/assignments" : "/admin/assignments";
  redirect(`${path}?message=${mutationOutcome(result) === "saved" ? "saved" : "failed"}`);
}

export async function submitPortalAssignment(id: string, form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.includes("student")) redirect("/account");
  const response = read(form, "response");
  const [assignment, scope] = await Promise.all([
    client.from("course_assignments").select("course_id,due_on,archived_at").eq("id", id).maybeSingle(),
    assignmentScope(client, "student", account.user.id),
  ]);
  if (assignment.error || scope.error || !uuid.test(id) || !assignment.data || assignment.data.archived_at ||
      !scope.ids?.includes(assignment.data.course_id) || (assignment.data.due_on && assignment.data.due_on < cairoDate()) ||
      !response || response.length > 10000) redirect(assignmentResult("/student/assignments", form, id, "failed"));
  const result = await client.from("course_assignment_submissions")
    .insert({ assignment_id: id, student_id: account.user.id, response }).select("assignment_id,student_id").single();
  redirect(assignmentResult("/student/assignments", form, id, mutationOutcome(result) === "saved" ? "saved" : "failed"));
}

export async function reviewPortalAssignment(assignmentId: string, studentId: string, form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.includes("teacher")) redirect("/account");
  const feedback = read(form, "feedback");
  const [assignment, scope] = await Promise.all([
    client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle(),
    assignmentScope(client, "teacher", account.user.id),
  ]);
  if (assignment.error || scope.error || !uuid.test(assignmentId) || !uuid.test(studentId) || !assignment.data ||
      !scope.ids?.includes(assignment.data.course_id) || !feedback || feedback.length > 5000) redirect(assignmentResult("/teacher/reviews", form, assignmentId, "failed"));
  const result = await client.from("course_assignment_submissions").update({ feedback })
    .eq("assignment_id", assignmentId).eq("student_id", studentId).select("assignment_id,student_id").maybeSingle();
  redirect(assignmentResult("/teacher/reviews", form, assignmentId, mutationOutcome(result) === "saved" ? "saved" : "failed"));
}

export async function updatePortalAssignment(assignmentId: string, form: FormData) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "teacher" || r === "admin" || r === "owner")) redirect("/account");
  const path = account.roles.some((role) => role === "admin" || role === "owner")
    ? "/admin/assignments" : "/teacher/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  const title = read(form, "title");
  const instructions = read(form, "instructions");
  const due = read(form, "due");

  const isAdminOrOwner = account.roles.some((r) => r === "admin" || r === "owner");
  let canEdit = false;
  if (isAdminOrOwner) {
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    const { data: courseRow, error: courseError } = await client
      .from("courses").select("id").eq("id", ass?.data?.course_id).eq("status", "published").maybeSingle();
    canEdit = !ass.error && !courseError && Boolean(courseRow);
  } else {
    const scope = await assignmentScope(client, "teacher", account.user.id);
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    const courseId = ass.data?.course_id;
    canEdit = !scope.error && !ass.error && Boolean(courseId) && Boolean(scope.ids?.includes(courseId));
  }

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
  if (!client || !account?.roles.some((r) => r === "teacher" || r === "admin" || r === "owner")) redirect("/account");
  const path = account.roles.some((role) => role === "admin" || role === "owner")
    ? "/admin/assignments" : "/teacher/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  const isAdminOrOwner = account.roles.some((r) => r === "admin" || r === "owner");
  let canDelete = false;
  if (isAdminOrOwner) {
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    if (!ass.error && ass?.data) {
      const { data: c, error: cErr } = await client.from("courses").select("id").eq("id", ass.data.course_id).eq("status", "published").maybeSingle();
      canDelete = !cErr && Boolean(c);
    }
  } else {
    const scope = await assignmentScope(client, "teacher", account.user.id);
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    const courseId = ass.data?.course_id;
    canDelete = !scope.error && !ass.error && Boolean(courseId) && Boolean(scope.ids?.includes(courseId));
  }

  if (!canDelete) redirect(`${path}?message=failed`);
  const result = await client.from("course_assignments").delete().eq("id", assignmentId).select("id").maybeSingle();
  const message = result.error?.code === "23503" ? "has-submissions" : mutationOutcome(result);
  redirect(`${path}?message=${message}`);
}

export async function archivePortalAssignment(assignmentId: string, archive: boolean) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((r) => r === "teacher" || r === "admin" || r === "owner")) redirect("/account");
  const path = account.roles.some((role) => role === "admin" || role === "owner")
    ? "/admin/assignments" : "/teacher/assignments";
  if (!uuid.test(assignmentId)) redirect(`${path}?message=failed`);

  const isAdminOrOwner = account.roles.some((r) => r === "admin" || r === "owner");
  let canArchive = false;
  if (isAdminOrOwner) {
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    if (!ass.error && ass?.data) {
      const { data: c, error: cErr } = await client.from("courses").select("id").eq("id", ass.data.course_id).eq("status", "published").maybeSingle();
      canArchive = !cErr && Boolean(c);
    }
  } else {
    const scope = await assignmentScope(client, "teacher", account.user.id);
    const ass = (await client.from("course_assignments").select("course_id").eq("id", assignmentId).maybeSingle()) as unknown as AssignmentMaybeSingle;
    const courseId = ass.data?.course_id;
    canArchive = !scope.error && !ass.error && Boolean(courseId) && Boolean(scope.ids?.includes(courseId));
  }

  if (!canArchive) redirect(`${path}?message=failed`);
  const result = await client.from("course_assignments")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", assignmentId).select("id").maybeSingle();
  redirect(`${path}?message=${mutationOutcome(result)}`);
}
