import { previewStudentId, previewTeacherId } from "@/features/chat/chat-data";
import { isStaffRole } from "@/features/support/staff-data";
import type { DashboardRole } from "@/dashboards/shared/types";
import type { LearningGroup } from "@/features/enrollments/data";

export const groupChatPermission = "page:group-chat";
export const canMonitorGroupChat = (role: DashboardRole) => role === "admin" || isStaffRole(role);
export const supportsGroupChat = (role: DashboardRole) =>
  role === "student" || role === "teacher" || canMonitorGroupChat(role);
export const groupChatHref = (role: DashboardRole, groupId?: string) =>
  `/workspace/${role}/group-chat${groupId ? `?group=${encodeURIComponent(groupId)}` : ""}`;

export function isGroupChatMember(
  role: DashboardRole,
  group: LearningGroup,
  assignments: Record<string, string>,
) {
  return group.active && (role === "student"
    ? group.studentIds.includes(previewStudentId)
    : role === "teacher" && assignments[group.courseId] === previewTeacherId);
}
