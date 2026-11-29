export const acceptanceRoutes = Object.freeze({
  owner: "/admin",
  admin: "/admin",
  manager: "/manager",
  customer_service: "/customer-service",
  support: "/support",
  teacher: "/teacher",
  student: "/student",
  parent: "/parent",
});

export function acceptanceOrigin(input = "https://liveschool.awexen.com") {
  const url = new URL(input);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  const approved = url.origin === "https://liveschool.awexen.com" ||
    (loopback && ["http:", "https:"].includes(url.protocol));
  if (!approved || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Read-only acceptance requires the approved production origin or a loopback origin");
  }
  return url.origin;
}

export function isReadOnlyRequest(origin, url, method) {
  return method === "GET" && new URL(url).origin === origin;
}
