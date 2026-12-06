# Current Production Role Inventory (Phase 3 baseline)

**Source:** Owner-supplied production preflight (`preflight.sql` run) + deployed SHA `1fb80886`.

## Role catalog (from migrations)
`owner` (المالك), `admin` (الإدارة), `manager` (مدير), `customer_service`, `support`, `teacher`, `student`, `parent` (per `20261119195502` + `20261124010000`).

## Owner account assignments (7 total)
| user_id | display_name | status |
|---|---|---|
| `9430cf19-4c39-454f-a96e-6184de3c4c21` | Mahmoud | **active** (legitimate) |
| `0220110a-12d1-4b38-b945-bd2ff0092415` | QA lsqa-963e0700a146 owner | disabled |
| `66c35b2c-9417-4ed1-8bac-88b5a18718be` | LiveSchool Candidate QA 5b25c995ac37011241 owner | disabled |
| `7b82a49f-49b8-457a-b982-7668a54451c9` | LiveSchool QA 0fa23d6305244581609e4e1f | disabled |
| `ca8c19cd-d564-47f9-b076-8aba5b4807fa` | LiveSchool QA 5fbe2a7f-3da owner | disabled |
| `d50eea21-ad86-4930-a680-e5457df23eb3` | LiveSchool QA 26e3eb83-6b9 owner | disabled |
| `f69d9fb6-1aee-4824-9f43-a1972c0a378c` | LiveSchool Candidate QA dfa1a07655c20ba135 owner | disabled |

## Key facts
- **1 active legitimate Owner** ("Mahmoud") — must be converted to Admin, not deleted.
- **6 disabled QA Owner accounts** — remove owner assignment in contract phase; do NOT activate.
- **No mixed owner/learner** (`accounts_with_owner_and_learner = []`).
- **Affected test student** verified Student-only (independent owner confirmation).
- **`assign_owner_role` EXECUTE** = postgres only (service_role cannot call).
- **No usable Admin confirmed** — Admin parity must be verified before Owner retirement.

## Retirement preconditions
1. Admin parity verified (Phase 2).
2. Last-Admin protection live (Phase 3).
3. Approved Admin account provisioned and authenticated.
4. Owner "Mahmoud" converted to Admin (Phase 4).
5. Only then remove Owner role assignments + retire owner-specific DB objects (Phase 5).