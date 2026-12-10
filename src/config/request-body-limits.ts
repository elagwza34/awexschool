export const defaultRequestBodyLimit = 1024 * 1024;
export const structureUploadBodyLimit = 6 * 1024 * 1024;

export function requestBodyLimit(pathname: string) {
  return pathname === "/admin/structure" ? structureUploadBodyLimit : defaultRequestBodyLimit;
}
