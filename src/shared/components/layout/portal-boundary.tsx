import type { ReactNode } from "react";

import type { DashboardRole } from "@/features/auth/dashboard-roles";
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
  // Owner-free: admin is the highest application role.
  if (!account?.roles.includes(role)) redirect("/account");
  return children;
}
