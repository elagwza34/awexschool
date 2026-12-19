"use server";

import { redirect } from "next/navigation";
import { sessionClient } from "@/lib/supabase/server";
import { parseCairoSessionStart } from "@/features/sessions/session-time";
import { manualMeetingUrl } from "@/features/integrations/meetings/manual";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const adminPaths = new Set(["/admin/remedial-classes", "/manager/remedial-classes", "/customer-service/remedial-classes", "/support/remedial-classes"]);

export async function updateRemedialSession(path: string, classId: string, form: FormData) {
  if (!adminPaths.has(path) || !uuid.test(classId)) redirect("/account");
  const operation = String(form.get("operation") ?? "");
  const session = String(form.get("session") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const starts = parseCairoSessionStart(String(form.get("starts") ?? ""));
  const duration = Number(form.get("duration"));
  const meeting = String(form.get("meeting") ?? "").trim();
  const link = meeting ? manualMeetingUrl(meeting) : null;
  const destination = (state: string) => path + "?" + new URLSearchParams({ class: classId, state });
  if ((session && !uuid.test(session)) ||
      (operation !== "save" && (!session || !["cancel", "complete"].includes(operation))) ||
      (operation === "save" && (!starts || title.length < 2 || title.length > 160 ||
        !Number.isInteger(duration) || duration < 15 || duration > 480 || (meeting && !link)))) {
    redirect(destination("session-invalid"));
  }
  const client = await sessionClient(true);
  const result = await client?.rpc("manage_remedial_session", {
    p_class: classId, p_session: session || null, p_title: title, p_starts_at: starts,
    p_duration: operation === "save" ? duration : null, p_operation: operation, p_join_url: link,
  });
  redirect(destination(result?.data && !result.error ? "saved"
    : result?.error?.message === "session_conflict" ? "session-conflict" : "session-failed"));
}

export async function openRemedialConversation(path: string, form: FormData) {
  if (path !== "/student/remedial-classes") redirect("/account");
  const id = String(form.get("class") ?? "");
  if (!uuid.test(id)) redirect(path);
  const client = await sessionClient(true);
  const thread = await client?.rpc("open_remedial_thread", { p_class: id });
  if (!thread?.error && typeof thread?.data === "string" && uuid.test(thread.data)) {
    redirect("/messages?" + new URLSearchParams({ thread: thread.data }));
  }
  redirect(path + "?" + new URLSearchParams({ class: id, state: "conversation-unavailable" }));
}

export async function updateRemedialClass(path: string, form: FormData) {
  if (!adminPaths.has(path)) redirect("/account");
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const id = read("class");
  const action = read("operation");
  const client = await sessionClient(true);
  let state = "failed";
  let selected = uuid.test(id) ? id : "";
  const subject = read("subject");
  const grade = read("grade");
  if (form.has("teacher") || action === "assign") redirect(path + "?state=failed");
  let teacher: string | null = null;
  if (client && selected && action === "save") {
    const current = await client.from("remedial_classes").select("teacher_id").eq("id", selected).maybeSingle();
    if (current.error || !current.data) redirect(path + "?state=failed");
    teacher = current.data.teacher_id;
  }
  if (client && action === "save" && (!id || selected) && read("name").length >= 3 && read("name").length <= 120 &&
      read("description").length <= 2000 && read("objectives").length <= 2000 && grade && subject &&
      /^\d{4}-\d{2}-\d{2}$/.test(read("start")) && /^\d{4}-\d{2}-\d{2}$/.test(read("end")) &&
      /^(?:[1-9][0-9]{0,2})$/.test(read("capacity")) && Number(read("capacity")) <= 500 &&
      (!teacher || uuid.test(teacher))) {
    const result = await client.rpc("remedial_save", {
      p_id: selected || null, p_name: read("name"), p_description: read("description"), p_objectives: read("objectives"),
      p_grade: grade, p_subject: subject, p_start: read("start"), p_end: read("end"),
      p_capacity: Number(read("capacity")), p_teacher: teacher || null,
    });
    if (!result.error && typeof result.data === "string" && uuid.test(result.data)) {
      selected = result.data;
      state = "saved";
    }
  } else if (client && selected && action === "status") {
    const result = await client.rpc("remedial_transition", { p_class: selected, p_status: read("status") });
    if (!result.error) state = "saved";
  } else if (client && selected && uuid.test(read("user")) && (action === "add" || action === "remove")) {
    const result = await client.rpc("remedial_member", { p_class: selected, p_student: read("user"), p_enrolled: action === "add" });
    if (!result.error) state = "saved";
  } else if (client && action === "delegate" && uuid.test(read("user"))) {
    const result = await client.rpc("remedial_delegate", {
      p_user: read("user"), p_capability: read("capability"), p_granted: read("granted") === "1",
    });
    if (!result.error) state = "saved";
  }
  redirect(path + "?" + new URLSearchParams({ ...(selected ? { class: selected } : {}), state }));
}

export async function deleteRemedialClass(path: string, form: FormData) {
  if (!adminPaths.has(path)) redirect("/account");
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const id = read("class");
  const client = await sessionClient(true);
  let state = "failed";
  let selected = "";
  if (client && uuid.test(id)) {
    const result = await client.rpc("remedial_delete", { p_class: id });
    if (!result.error && typeof result.data === "string" && uuid.test(result.data)) {
      selected = result.data;
      state = "saved";
    }
  }
  redirect(path + "?" + new URLSearchParams({ ...(selected ? { class: selected } : {}), state }));
}
