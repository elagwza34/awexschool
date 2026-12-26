const portalRoute = /^\/(?:account\/teacher(?:\/documents)?$|student|teacher|parent|admin|manager|support|customer-service|workspace|messages|notifications|finance|reports|exams|exam-management)(?:\/|$)/;
const adminRoute = /^\/(?:admin|manager)(?:\/|$)/;
const customerServiceRoute = /^\/customer-service(?:\/|$)/;
const authRoute = /^\/(?:login|register)(?:\/|$)/;
const adminRoles = new Set(["admin", "manager"]);

// The route still verifies the account and object access on every request.
export function isPrivateFileRequest(pathname: string, method: string) {
  return (method === "GET" || method === "POST") &&
    (pathname === "/api/portal-file" || pathname === "/api/lesson-material");
}

export type RouteAccess = {
  authenticated: boolean;
  roles: readonly string[];
};

export type SessionVerificationMode = "none" | "user" | "roles";

export function sessionVerificationMode(pathname: string): SessionVerificationMode {
  if (pathname === "/owner") return "roles";
  if (adminRoute.test(pathname) || customerServiceRoute.test(pathname)) return "roles";
  if (portalRoute.test(pathname) || authRoute.test(pathname)) return "user";
  return "none";
}

export function routeAccessRedirect(pathname: string, access: RouteAccess, search = "") {
  if (authRoute.test(pathname) && access.authenticated) return "/";
  if (pathname === "/owner") {
    // Owner-free: /owner is retired; admin is the highest role.
    return !access.authenticated ? `/login?next=${encodeURIComponent(pathname + search)}` : access.roles.includes("admin") ? null : "/?message=denied";
  }
  if (!portalRoute.test(pathname)) return null;
  if (!access.authenticated) return `/login?next=${encodeURIComponent(pathname + search)}`;
  if (customerServiceRoute.test(pathname) && !access.roles.includes("customer_service")) {
    return "/?message=denied";
  }
  if (adminRoute.test(pathname) && !access.roles.some((role) => adminRoles.has(role))) {
    return "/?message=denied";
  }
  return null;
}
