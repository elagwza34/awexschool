# Teacher intake

The teacher feature owns application fields, drafts, preliminary acceptance, evidence and activation checks. The public application and Google profile routes render the same form. The authenticated applicant dashboard, application and tracking routes show outstanding agreements for the current applicant. Administrative review stays at `/admin/teacher-applications`.

The server selects the actor from the verified session. Drafts exclude credentials, attachments, legal consent and payment identifiers. Additional subject selections express interest only. The existing specialization process grants teaching rights separately.

The server-only records and access log are introduced by `20261219180000_teacher_intake_records.sql`. The extended RPC calls the existing verified submission function in one transaction. An activation trigger protects extended requests. Older applications do not require a record. Keep these tables out of client grants, analytics and Realtime. Treat their backups as sensitive. Files are stored in the restricted database record and count towards database usage. Base64 is an encoding and provides no additional encryption. Document checks cover signatures and size, with image re-encoding. There is no malware scanner.

The thin `GET /api/teacher-evidence` route delegates to the teacher review action. It requires an active administrator, a permitted evidence type, scoped destination history for financial evidence and successful audit insertion before sending a non-cacheable download. Never log request bodies or downloaded evidence. The destination flow still requires the existing channel configuration, encryption key, identity checks and approval. Do not enable a channel by default.

Run `scripts/test-native-contracts.ps1 -IntakeOnly` on an unused loopback port and run the Google fixture in `playwright.teacher-guest.config.ts`. Verify the agreement round trip separately with synthetic identities. Keep live applications out of QA lists unless notification and administrator visibility are isolated.

For a release rollback, revert the application commit through normal Git review and retain the additive migration and audit records. Keep activation blocked for extended applications until a compatible reviewer is available. The pre-change production trigger and submission definitions were backed up with Windows DPAPI. No production rows were rewritten by the migration.
