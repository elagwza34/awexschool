export const pageSizes = [10, 25, 50, 100] as const;
export type ListQuery = Partial<
  Record<"q" | "page" | "size" | "sort" | "dir" | "state" | "category" | "stage" | "subject" | "teacher", string>
>;

export function listWindow(query: ListQuery, defaultSize = 25) {
  const size = pageSizes.find((n) => String(n) === query.size) ?? defaultSize;
  const page = typeof query.page === "string" && /^[1-9]\d{0,6}$/.test(query.page) ? Number(query.page) : 1;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const start = (page - 1) * size;
  return {
    page,
    size,
    start,
    end: start + size - 1,
    term,
    pattern: "%" + term.replace(/[\\%_]/g, "\\$&") + "%",
    ascending: query.dir !== "desc",
  };
}

export function isReference(value: string) {
  return /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
}

// Quote literal user text inside PostgREST's OR grammar. Never accept column names from the URL.
export function anyText(columns: string[], pattern: string) {
  const literal = pattern.replace(/["\\]/g, "\\$&");
  return columns.map((field) => field + '.ilike."' + literal + '"').join(",");
}

// Isolate independent queues that share a page with a directory.
export function queueQuery(query: object, scope: string): ListQuery {
  return Object.fromEntries(
    Object.entries(query)
      .filter(([key]) => key.startsWith(scope + "."))
      .map(([key, value]) => [key.slice(scope.length + 1), value]),
  );
}

// Legacy RPCs return one JSON value. Keep the full response on the server.
export function queueWindow<T>(rows: T[], query: object, scope: string, describe: (row: T) => string) {
  const filters = queueQuery(query, scope);
  const { start, end, term, ascending } = listWindow(filters);
  const matches = rows.filter((row) => describe(row).toLowerCase().includes(term.toLowerCase()));
  if (filters.sort === "name")
    matches.sort((a, b) => describe(a).localeCompare(describe(b), "ar") * (ascending ? 1 : -1));
  return { total: matches.length, rows: matches.slice(start, end + 1) };
}
