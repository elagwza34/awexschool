import Link from "next/link";
import {
  BookOpen,
  ClipboardCheck,
  PlusCircle,
  UserCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";

type Action = { id: string; label: string; href: string; icon: LucideIcon };

const baseActions: Action[] = [
  { id: "teachers", label: "اعتماد طلبات المعلمين", href: "/admin/people?tab=teacher&view=applications&filter=pending", icon: UserCheck },
  { id: "content", label: "مراجعة المحتوى التعليمي", href: "/admin/catalog?tab=review", icon: ClipboardCheck },
  { id: "group", label: "إنشاء مجموعة جديدة", href: "/admin/groups", icon: PlusCircle },
  { id: "finance", label: "إدارة المدفوعات", href: "/finance", icon: Wallet },
  { id: "course", label: "إضافة مقرر جديد", href: "/admin/catalog", icon: BookOpen },
];

export function QuickActionsPanel({ canManagePlatform }: { canManagePlatform: boolean }) {
  const actions = baseActions.filter((action) => action.id !== "finance" || canManagePlatform);
  return (
    <section aria-labelledby="quick-actions-title" className="soft-card p-4 sm:p-5">
      <h2 id="quick-actions-title" className="mb-3 text-[17px] font-bold sm:text-lg">
        إجراءات سريعة
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {actions.map(({ id, label, href, icon: Icon }) => (
          <li key={id} className="min-w-0">
            <Link
              href={href}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-input bg-white px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:bg-[#f7fbf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 break-words">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}