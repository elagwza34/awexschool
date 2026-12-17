import type { ReactNode } from "react";
import { PortalBoundary } from "@/shared/components/layout/portal-boundary";

export default function CustomerServiceLayout({ children }: { children: ReactNode }) {
  return <PortalBoundary role="customer_service">{children}</PortalBoundary>;
}
