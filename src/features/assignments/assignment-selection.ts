export function assignmentSelection(value: unknown) {
  if (value === undefined) return undefined;
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
    ? value.toLowerCase() : null;
}

export function assignmentNoticeHref(role: string, source: string | null) {
  if (role === "teacher") return "/teacher";
  const path = `/${role}/assignments`;
  const assignment = assignmentSelection(source);
  return assignment ? `${path}?assignment=${assignment}` : path;
}
