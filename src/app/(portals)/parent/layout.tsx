import { PortalBoundary } from "@/shared/components/layout/portal-boundary";
import { ParentSelectionProvider } from "@/dashboards/shared/interactive-workspaces";
export default function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PortalBoundary role="parent">
      <ParentSelectionProvider>{children}</ParentSelectionProvider>
    </PortalBoundary>
  );
}
