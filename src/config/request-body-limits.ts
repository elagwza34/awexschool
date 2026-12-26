export const defaultRequestBodyLimit = 1024 * 1024;
export const structureUploadBodyLimit = 6 * 1024 * 1024;

export function requestBodyLimit(pathname: string) {
  if (pathname === "/api/lesson-material" || pathname === "/api/portal-file") {
    return 5 * 1024 * 1024 + 32768;
  }
  return ["/admin/structure","/account/google","/teachers/apply","/account/teacher","/account/teacher/documents","/account"].includes(pathname) ? structureUploadBodyLimit : defaultRequestBodyLimit;
}
