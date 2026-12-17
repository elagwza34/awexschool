export const examId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function canManageExams(roles: readonly string[]) {
  return roles.some(role => ["teacher", "admin", "manager"].includes(role));
}

export function examDestination(roles: readonly string[]) {
  if (roles.includes("student") || roles.includes("parent")) return "/exams";
  return canManageExams(roles) ? "/exam-management" : null;
}
