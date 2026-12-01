import type { Metadata } from "next";
import { PortalShell } from "@/dashboards/shared/portal-shell";
import { RequestForm } from "@/features/support/request-form";

export const metadata: Metadata = { title: "طلبات ولي الأمر للدعم" };

export default function ParentHelpPage() {
  return (
    <PortalShell role="parent">
      <RequestForm source="parent" />
    </PortalShell>
  );
}
