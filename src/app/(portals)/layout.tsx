import type { ReactNode } from "react";
import Link from "next/link";
import { InboxProvider } from "@/features/messaging/inbox-provider";
import { Notifications } from "@/features/messaging/notifications";
import { LivePortalNavigation } from "@/components/layout/live-portal-navigation";
import { reportingDashboardHref } from "@/features/reporting/activity";
import { messagesPath } from "@/features/auth/dashboard-roles";
import { getAccount } from "@/features/auth/supabase-server";
import { PortalPreviewProvider } from "@/features/dashboards/preview-context";
import { AssignmentProvider } from "@/features/assignments/context";
import { ContentProvider } from "@/features/content/context";

export const dynamic = "force-dynamic";

export default async function PortalsLayout({ children }: { children: ReactNode }) {
  const account = await getAccount();
  return (
    <PortalPreviewProvider>
      <AssignmentProvider>
        <ContentProvider>
          {account ? <InboxProvider accountId={account.user.id} roles={account.roles}>
            <LivePortalNavigation name={account.name} roles={account.roles} />
            <nav aria-label="روابط البوابة" className="dashboard-width flex flex-wrap items-center justify-end gap-x-4 gap-y-1 pt-2 print:hidden">
              <Link href={messagesPath} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">الرسائل</Link>
              {account.roles.some((role) => ["student","parent","teacher","admin","owner","manager"].includes(role)) &&
                <Link href="/exams" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">الاختبارات</Link>}
              {!account.roles.every((role) => role === "support") &&
                <Link href="/finance" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">الاشتراكات والمالية</Link>}
              <Link href={reportingDashboardHref(account.roles)} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">التقارير</Link>
              <Notifications compact />
            </nav>
            {children}
          </InboxProvider> : children}
        </ContentProvider>
      </AssignmentProvider>
    </PortalPreviewProvider>
  );
}
