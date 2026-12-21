import { publicAccountDestination } from "@/features/auth/public-account-destination";
import { SiteFooter } from "@/shared/components/layout/site-footer";
import { PublicBottomActions } from "@/features/home/public-bottom-actions";

export const dynamic = "force-dynamic";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 pt-20">
        {children}
      </main>
      <SiteFooter />
      <PublicBottomActions dashboardHref={await publicAccountDestination()} />
    </div>
  );
}
