"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { applyEnrollmentReview, readCoursePublication, readEnrollmentReview, editCourse, deleteCourse, clearCatalogCache } from "./catalog-mutations";

export { editCourse, deleteCourse, clearCatalogCache };

async function requireCatalogAdmin() {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  return client;
}

export async function assignDraft(form: FormData) {
  await requireCatalogAdmin();
  const publication = readCoursePublication(form);
  const client = await sessionClient(true);
  const teacher = String(form.get("teacher") ?? "");
  if (!publication || !client || !teacher) redirect("/admin/catalog?notice=publish-failed");
  const { title, description, track, grade, subject } = publication;
  const { data, error } = await client.rpc("assign_course_draft", {
    p_teacher: teacher, p_title: title, p_description: description, p_track: track, p_grade: grade, p_subject: subject,
  });
  if (error || !data) redirect(`/admin/catalog?track=${track}&notice=publish-failed`);
  revalidatePath("/teacher/courses");
  redirect("/admin/catalog?tab=review&notice=assigned");
}

export async function archiveCourse(course: string, track: string) {
  const client = await requireCatalogAdmin();
  const destination = `/admin/catalog?track=${track === "languages" ? "languages" : "arabic"}`;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(course)) redirect(`${destination}&notice=archive-failed`);
  const activeEnrollment = await client.from("course_enrollments").select("requester_id")
    .eq("course_id", course).eq("status", "active").maybeSingle();
  if (activeEnrollment.error || activeEnrollment.data) redirect(`${destination}&notice=archive-failed`);
  const { data, error } = await client.from("courses").update({ status: "archived" })
    .eq("id", course).eq("status", "published").select("id").maybeSingle();
  if (error || !data) redirect(`${destination}&notice=archive-failed`);
  revalidatePath("/courses");
  revalidatePath(`/courses/${course}`);
  revalidatePath("/groups");
  redirect(`${destination}&notice=archived`);
}

export async function reviewEnrollment(course: string, requester: string, form: FormData) {
  const account = await getAccount();
  if (!account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  const client = await sessionClient(true);
  if (!client) redirect("/account");
  const review = readEnrollmentReview(course, requester, form);
  if (!review) redirect("/admin/catalog?tab=enrollments&notice=invalid");
  const outcome = await applyEnrollmentReview(client, review);
  const notice = outcome === "saved" ? "reviewed" : outcome === "identity_unresolved" ? "identity-unresolved" : "failed";
  redirect(`/admin/catalog?tab=enrollments&notice=${notice}`);
}
