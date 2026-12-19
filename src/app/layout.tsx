import type { Metadata } from "next";
import { SiteHeader } from "@/shared/components/layout/site-header";
import { getAccount, getVerifiedSession } from "@/lib/supabase/server";
import { isTeacherApplicant } from "@/features/teachers/teacher-session";
import { verifiedGoogleIdentity } from "@/features/auth/google-flow";
import { dashboardFor } from "@/features/auth/dashboard-roles";
import { TeacherApplicationsProvider } from "@/features/teachers/applications-context";
import { PermissionPreviewProvider } from "@/dashboards/shared/permissions-context";
import { EnrollmentPreviewProvider } from "@/features/enrollments/context";
import { StaffPreviewProvider } from "@/features/support/staff-context";
import "@fontsource-variable/cairo";
import "../styles/globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "liveschool | كل فهم.. بداية جديدة", template: "%s | liveschool" },
  description:
    "تصفّح مقررات LiveSchool الدراسية وسجّل طلب التحاقك.",
  robots: { index: false, follow: false },
};

async function headerDestination() {
  const account = await getAccount();
  if (account?.roles.length) return dashboardFor(account.roles);
  // Applicants may be authenticated while profile RLS hides their roleless row.
  const session = await getVerifiedSession();
  if (!session) return undefined;
  if (await isTeacherApplicant(session.client)) return "/account/teacher";
  if (verifiedGoogleIdentity(session.user)) {
    const state = await session.client.rpc("google_account_state");
    if (!state.error && state.data === "incomplete") return "/account/google";
  }
  return account ? "/account" : undefined;
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const dashboardHref = await headerDestination();
  return (
    <html lang="ar" dir="rtl">
      <body>
        <a
          className="fixed start-4 top-4 z-50 -translate-y-32 rounded-xl bg-primary px-4 py-3 text-white focus:translate-y-0"
          href="#main-content"
          tabIndex={0}
        >
          انتقل إلى المحتوى
        </a>
        <SiteHeader dashboardHref={dashboardHref} />
        <PermissionPreviewProvider>
          <EnrollmentPreviewProvider>
            <StaffPreviewProvider>
              <TeacherApplicationsProvider>{children}</TeacherApplicationsProvider>
            </StaffPreviewProvider>
          </EnrollmentPreviewProvider>
        </PermissionPreviewProvider>
      </body>
    </html>
  );
}
