# Rollback and recovery

Before production changes, record the exact current Hostinger build, migration ledger, assignment grants, and authenticated report function definition. Verify an encrypted and restorable database archive no older than the project RPO, plus required Storage object bytes. Rehearse restoration into a separate service, check users, memberships, permissions and object links, and record elapsed recovery time. Existing provider settings and a historical dump alone do not establish recoverability.

Prefer rolling back the application to the retained compatible build. Both SQL files are transactional. A failed execution rolls back its own changes. A successful reporting change can be reverted through an owner-approved forward migration restoring the captured pre-change function body with CREATE OR REPLACE and its recorded ACL. Do not rerun the historical migration or roll production data back merely to change source code. Keep the assignment guard during an app rollback. A database change to remove it requires explicit approval, removal of the trigger before the function, and separate review before restoring any broader grants. Verify migration ledger, Auth, protected routes, Site Lock and key read-only reports after any rollback.

Current production recovery point, retention attestation, Storage coverage and the exact rollback artifact remain unverified.
