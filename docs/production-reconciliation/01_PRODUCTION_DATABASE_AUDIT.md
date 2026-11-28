# Production database audit

The application URL and CLI link identify project `ttldhvtrhsaiqxddcdwa`. A read-only service-credential request to PostgREST OpenAPI returned HTTP 200 and 62 API paths. No customer rows were retrieved.

| Production object | Observation |
| --- | --- |
| `course_enrollments`, `session_attendance`, `teacher_intake_challenges` | Exposed in the service API |
| `request_course_enrollment`, `can_read_course_lessons`, `submit_teacher_application`, `review_teacher_application_as_admin` | Exposed in the service API |
| `record_session_attendance`, `owner_change_managed_account`, `assign_service_request` | Exposed in the service API |
| `send_direct_chat` | Absent from the service API description. Underlying database existence is undetermined. |

The publishable-key OpenAPI request returned HTTP 401. This result does not establish individual guest grants. The connector denied SQL access. Linked CLI Postgres disconnected, and linked CLI SQL through the Management API returned HTTP 500 with ?Failed to check user auth status.?

Full schemas, definitions, grants, constraints, RLS, Storage policies, roles, migration history, and integrity fingerprints remain unverified.

## Management API SQL follow-up

The linked CLI SQL path is working for metadata reads. It returned 38 public tables and 18 recorded migration versions. Actual catalog inspection confirmed authenticated execute and no guest execute for the inspected lesson-access, enrollment, teacher-application, attendance, service-assignment and owner RPCs.

Production has RLS read policies for authoritative student enrollments, linked guardians, attendance records and frozen roster entries and snapshots. The deployed attendance RPC derives the actor from Auth, checks active teacher status and session ownership, requires a frozen snapshot and a roster entry, and records state changes and events together. There were four attendance foreign keys and zero attendance rows missing their roster entry. These were read-only checks. Real authenticated mutations remain unverified.

## Production chat and progress compatibility

The chat threads, participants and messages tables have RLS, authenticated SELECT, no authenticated INSERT and no guest SELECT. No public chat RPC exists. These findings confirm the production write gate and do not establish approval for any live chat rollout.

The progress migration dependencies exist in production with expected column types. Profiles and lessons have the referenced primary keys. Both internal authorization helpers exist and authenticated EXECUTE is granted. The lesson completion table remains absent in production.

## Authorized production release

Production now records 25 migrations. Lesson completions has the expected primary key, two restrictive foreign keys, two indexes, RLS, and two policies. Progress RPC execution is granted to authenticated users only outside the owner role. Readback returned zero persisted synthetic rows.
