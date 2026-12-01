import { getAccount, ownerClient } from "@/lib/supabase/server";
import { dashboardRoles } from "@/features/auth/dashboard-roles";
import { updateManagedAccount } from "@/features/auth/owner-administration-actions";
import { Button } from "@/shared/components/ui/button";

export async function OwnerAccounts({ accountUpdate }: { accountUpdate?: string }) {
  const account = await getAccount();
  if (!account?.roles.includes("owner")) return null;

  const staffRoles: Record<string, string> = {
    admin: "إدارة",
    manager: "مدير",
    support: "دعم فني",
    customer_service: "خدمة العملاء",
  };
  const statuses: Record<string, string> = {
    pending: "قيد التحقق",
    active: "نشط",
    disabled: "موقوف",
  };

  const admin = ownerClient();
  const directory = await admin?.auth.admin.listUsers({ page: 1, perPage: 50 });
  const ownerUsers = directory?.data?.users ?? [];
  const ids = ownerUsers.map(({ id }) => id);
  const [profiles, assignedRoles] = admin && ids.length ? await Promise.all([
    admin.from("profiles").select("user_id,display_name,status").in("user_id", ids),
    admin.from("account_roles").select("user_id,role_code").in("user_id", ids),
  ]) : [null, null];
  const ownerProfiles = profiles?.data;
  const ownerAssignedRoles = assignedRoles?.data;
  const ownerError = !directory || Boolean(directory.error || profiles?.error || assignedRoles?.error);

  return (
    <section id="admin-accounts" className="space-y-3">
      <h2 className="text-lg font-bold">المستخدمون والفريق</h2>
      {ownerError && <p role="alert">تعذّر تحميل دليل الحسابات.</p>}
      {accountUpdate === "saved" && <p role="status">تم حفظ تحديث الحساب.</p>}
      {accountUpdate === "failed" && <p role="alert">تعذّر تحديث الحساب. راجع الحالة الحالية وحاول مرة أخرى.</p>}
      {!ownerError && (
        <ul className="divide-y">
          {ownerUsers.map((user) => {
            const profile = ownerProfiles?.find(
              ({ user_id }) => user_id === user.id
            );
            const roles =
              (ownerAssignedRoles ?? [])
                .filter(({ user_id }) => user_id === user.id)
                .map(({ role_code }) => role_code as string) ?? [];
            const managed =
              profile &&
              roles.length > 0 &&
              !roles.includes("owner") &&
              user.id !== account?.user.id;
            const staffRole =
              roles.length === 1 &&
              Object.hasOwn(staffRoles, roles[0])
                ? roles[0]
                : null;
            return (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {profile?.display_name ?? "حساب"}
                  </p>
                  <bdi className="break-all text-sm">
                    {user.email ?? user.id}
                  </bdi>
                  <p className="text-sm text-muted-foreground">
                    {roles
                      .map(
                        (key) =>
                          dashboardRoles.find(
                            ({ role }) => role === key
                          )?.label ?? key
                      )
                      .join(", ")}
                    {profile && ` · ${statuses[profile.status ?? ""] ?? profile.status}`}
                  </p>
                </div>
                {managed && (
                  <div className="flex flex-wrap gap-2">
                    <form action={updateManagedAccount}>
                      <input type="hidden" name="account" value={user.id} />
                      <input type="hidden" name="kind" value="status" />
                      <input type="hidden" name="expected" value={profile?.status ?? ""} />
                      <Button
                        variant="outline"
                        name="value"
                        value={
                          profile?.status === "active"
                            ? "disabled"
                            : "active"
                        }
                      >
                        {profile?.status === "active"
                          ? "تعليق الحساب"
                          : "تفعيل الحساب"}
                      </Button>
                    </form>
                    {staffRole && (
                      <form
                        action={updateManagedAccount}
                        className="flex flex-wrap gap-2"
                      >
                        <input type="hidden" name="account" value={user.id} />
                        <input type="hidden" name="kind" value="staff_role" />
                        <input type="hidden" name="expected" value={staffRole} />
                        <select
                          aria-label="دور الفريق"
                          className="field w-auto"
                          name="value"
                          defaultValue=""
                          required
                        >
                          <option value="">اختر الدور</option>
                          {Object.entries(staffRoles)
                            .filter(([value]) => value !== staffRole)
                            .map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                        </select>
                        <Button variant="outline">حفظ الدور</Button>
                      </form>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
