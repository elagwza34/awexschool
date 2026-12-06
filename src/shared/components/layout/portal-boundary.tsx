import type { ReactNode } from "react";

import type { DashboardRole } from "@/dashboards/shared/types";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/supabase/server";
export type PortalRole = DashboardRole;

export async function PortalBoundary({
  role,
  children,
}: {
  role: PortalRole;
  children: ReactNode;
}) {
  const account = await getAccount();
  // Compatibility phase: admin is highest role and may access owner pages; owner may access admin pages.
  const roleAllowed = account?.roles.includes(role)
    || (role === "admin" && account?.roles.includes("owner"))
    || (role === "owner" && account?.roles.includes("admin"));
  if (!roleAllowed) redirect("/account");
  return children;
}
