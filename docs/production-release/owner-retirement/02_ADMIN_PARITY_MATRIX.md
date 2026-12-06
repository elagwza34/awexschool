# Admin Capability Parity Matrix (Phase 2)

**Goal:** Admin becomes the highest application role, performing all legitimate Owner operations. No unrestricted privileges for Student/Parent/Teacher/Support.

## Parity matrix (Owner → Admin)

| Capability | Owner (current) | Admin (target) | Delegated staff | Notes |
|---|---|---|---|---|
| Account creation/management | ✓ (`addUser`, `requireOwner`) | ✓ (transfer `requireOwner`→`requireAdmin`) | — | `assign_created_account_role` (service_role) |
| Role assignment/staff admin | ✓ (`/owner/permissions`) | ✓ (`/admin/permissions`) | — | `ownerOnly` links → admin |
| Teacher onboarding/applications | ✓ | ✓ | — | `array['admin','owner']` → `array['admin']` |
| Course approvals | ✓ | ✓ | — | catalog admin |
| Remedial class management | ✓ (`array['owner']`) | ✓ (`array['admin']`) | delegated `remedial_permissions` | expand-contract |
| Session scheduling | ✓ (`array['owner','admin']`) | ✓ (`array['admin']`) | — | already admin-inclusive |
| Attendance administration | ✓ | ✓ | — | session admin |
| Finance administration | ✓ (owner-only RPCs) | ✓ (transfer owner-only→admin) | `finance_permissions` | `finance_delegate`, `finance_method`, `finance_enable_course` |
| Chat administration | ✓ (`array['owner']`) | ✓ (`array['admin']`) | — | admin queue |
| Customer service oversight | ✓ | ✓ | — | CS scope |
| Platform settings | ✓ (`/owner/settings`) | ✓ (`/admin/settings`) | — | `ownerOnly` → admin |
| Notifications/reports | ✓ (`array['owner']`) | ✓ (`array['admin']`) | — | reporting activity |

## Code changes required (contract phase, after DB migration)
1. `requireOwner()` → `requireAdmin()` (check `roles.includes("admin")`).
2. `roles.includes("owner")` → `roles.includes("admin")` everywhere (owner-specific checks only).
3. `ownerOnly` link filter → admin-only (or remove `ownerOnly` and rely on admin).
4. `/owner` routes → redirect to `/admin` (or remove).
5. `owner-administration-actions.ts` → merge into admin actions; `owner_change_managed_account` → admin equivalent.
6. `finance/operations.ts` owner-only → admin.
7. DB role arrays `array['owner','admin']` → `array['admin']`; `array['owner']` → `array['admin']` (expand-contract: add admin first, then remove owner).

## Non-negotiable constraints
- Do NOT grant Student/Parent/Teacher/Support any new privileges.
- Preserve delegated staff permissions (`remedial_permissions`, `finance_permissions`).
- `ownerClient()` (service-role) is NOT owner-role — keep as privileged client (rename optional, separate refactor).
- Last-Admin protection (Phase 3) must be in place before removing Owner.