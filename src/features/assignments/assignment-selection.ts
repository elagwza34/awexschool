export function assignmentSelection(value: unknown) {
  if (value === undefined) return undefined;
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
    ? value.toLowerCase() : null;
}

export function assignmentNoticeHref(role: string, source: string | null) {
  const path = `/${role}/assignments`;
  const assignment = assignmentSelection(source);
  if (role === "teacher") return assignment ? `${path}?task=${assignment}` : path;
  return assignment ? `${path}?assignment=${assignment}` : path;
}
