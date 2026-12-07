import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { mutationOutcome, type MutationOutcome } from "@/shared/utils/mutation-result";

const catalogId = /^[a-z0-9-]{1,120}$/i;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function requireCatalogAdmin() {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  return client;
}

export async function publishCourse(form: FormData) {
  "use server";
  const client = await requireCatalogAdmin();
  const publication = readCoursePublication(form);
  if (!publication) redirect("/admin/catalog?notice=publish-failed");
  const { title, description, track, grade, subject } = publication;
  const [gradeRow, subjectRow] = await Promise.all([
    client.from("grades").select("id").eq("id", grade).maybeSingle(),
    client.from("subjects").select("id").eq("id", subject).maybeSingle(),
  ]);
  if (gradeRow.error || subjectRow.error || !gradeRow.data || !subjectRow.data) {
    redirect(`/admin/catalog?track=${track}&notice=publish-failed`);
  }

  const coverFile = form.get("cover");
  let coverPath: string | undefined;
  if (coverFile instanceof File && coverFile.size > 0) {
    if (!["image/webp", "image/png", "image/jpeg"].includes(coverFile.type) || coverFile.size > 2 * 1024 * 1024) {
      redirect(`/admin/catalog?track=${track}&notice=publish-failed`);
    }
    const ext = coverFile.type === "image/webp" ? "webp" : coverFile.type === "image/png" ? "png" : "jpg";
    const key = `course-covers/${randomUUID()}.${ext}`;
    const upload = await client.storage.from("course-covers").upload(key, coverFile, { upsert: false, contentType: coverFile.type });
    if (upload.error) {
      redirect(`/admin/catalog?track=${track}&notice=publish-failed`);
    }
    coverPath = `/${key}`;
  }

  const slug = randomUUID();
  const result = await client.from("courses").insert({
    slug, title, description, track, status: "published",
    grade_id: grade, subject_id: subject,
    ...(coverPath ? { cover_path: coverPath } : {}),
  }).select("id").single();
  redirect(mutationOutcome(result) === "saved"
    ? `/admin/catalog?track=${track}&notice=published&published=${slug}`
    : `/admin/catalog?track=${track}&notice=publish-failed`);
}

export async function archiveCourse(course: string, track: string) {
  "use server";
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

export async function editCourse(form: FormData) {
  "use server";
  const client = await requireCatalogAdmin();
  const courseId = String(form.get("courseId") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const grade = String(form.get("grade") ?? "").trim();
  const subject = String(form.get("subject") ?? "").trim();
  const track = String(form.get("track") ?? "");
  if (!uuid.test(courseId) || title.length < 3 || title.length > 160 || description.length > 3000 ||
      !["arabic", "languages"].includes(track) || !catalogId.test(grade) || !catalogId.test(subject)) {
    redirect(`/admin/catalog?track=${track}&notice=edit-failed`);
  }
  const [gradeRow, subjectRow] = await Promise.all([
    client.from("grades").select("id").eq("id", grade).maybeSingle(),
    client.from("subjects").select("id").eq("id", subject).maybeSingle(),
  ]);
  if (gradeRow.error || subjectRow.error || !gradeRow.data || !subjectRow.data) {
    redirect(`/admin/catalog?track=${track}&notice=edit-failed`);
  }

  const coverFile = form.get("cover");
  let coverPath: string | undefined;
  if (coverFile instanceof File && coverFile.size > 0) {
    if (!["image/webp", "image/png", "image/jpeg"].includes(coverFile.type) || coverFile.size > 2 * 1024 * 1024) {
      redirect(`/admin/catalog?track=${track}&notice=edit-failed`);
    }
    const ext = coverFile.type === "image/webp" ? "webp" : coverFile.type === "image/png" ? "png" : "jpg";
    const key = `course-covers/${randomUUID()}.${ext}`;
    const upload = await client.storage.from("course-covers").upload(key, coverFile, { upsert: false, contentType: coverFile.type });
    if (upload.error) {
      redirect(`/admin/catalog?track=${track}&notice=edit-failed`);
    }
    coverPath = `/${key}`;
  }

  const updateData: Record<string, unknown> = {
    title, description, track, grade_id: grade, subject_id: subject,
  };
  if (coverPath) updateData.cover_path = coverPath;

  const { error } = await client.from("courses").update(updateData).eq("id", courseId);
  if (error) redirect(`/admin/catalog?track=${track}&notice=edit-failed`);
  revalidatePath("/courses");
  revalidatePath(`/courses/${courseId}`);
  revalidatePath("/admin/catalog");
  redirect(`/admin/catalog?track=${track}&notice=edited`);
}

export async function deleteCourse(course: string) {
  "use server";
  const client = await requireCatalogAdmin();
  const destination = "/admin/catalog";
  if (!uuid.test(course)) redirect(`${destination}?notice=delete-failed`);
  const activeEnrollment = await client.from("course_enrollments").select("requester_id")
    .eq("course_id", course).eq("status", "active").maybeSingle();
  if (activeEnrollment.error || activeEnrollment.data) redirect(`${destination}?notice=delete-failed`);
  const { error } = await client.from("courses").delete().eq("id", course).in("status", ["published", "archived"]);
  if (error) redirect(`${destination}?notice=delete-failed`);
  revalidatePath("/courses");
  revalidatePath(`/courses/${course}`);
  revalidatePath("/admin/catalog");
  redirect(`${destination}?notice=deleted`);
}

export async function clearCatalogCache() {
  "use server";
  await requireCatalogAdmin();
  revalidatePath("/courses");
  revalidatePath("/admin/catalog");
  revalidatePath("/");
  redirect("/admin/catalog?notice=cache-cleared");
}

export async function reviewEnrollment(course: string, requester: string, form: FormData) {
  "use server";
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

export function readCoursePublication(form: FormData) {
  const title = String(form.get("title") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const track = String(form.get("track") ?? "");
  const grade = String(form.get("grade") ?? "").trim();
  const subject = String(form.get("subject") ?? "").trim();
  if (title.length < 3 || title.length > 160 || description.length > 3000 ||
      !["arabic", "languages"].includes(track) || !catalogId.test(grade) || !catalogId.test(subject)) return null;
  return { title, description, track, grade, subject };
}

export function readEnrollmentReview(course: string, requester: string, form: FormData) {
  const status = String(form.get("status") ?? "").trim();
  if ((status !== "active" && status !== "declined") || !uuid.test(course) || !uuid.test(requester)) return null;
  return { course, requester, status };
}

export type EnrollmentReviewOutcome = MutationOutcome | "identity_unresolved";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message
    : typeof error === "object" && error !== null && "message" in error ? String(error.message) : "";
}

export async function applyEnrollmentReview(
  client: SupabaseClient,
  review: NonNullable<ReturnType<typeof readEnrollmentReview>>,
): Promise<EnrollmentReviewOutcome> {
  const { data, error } = await client.rpc("review_course_enrollment_as_admin", {
    p_course: review.course,
    p_requester: review.requester,
    p_status: review.status,
  });
  if (error) {
    return errorMessage(error).includes("enrollment_identity_unresolved") ? "identity_unresolved" : "failed";
  }
  return data === true ? "saved" : "not_found";
}
