# Feature gap matrix

| Area | Status | Evidence and remaining work |
|---|---|---|
| Public applicant and registration entry | COMPLETE — PRODUCTION VERIFIED | Both entry routes return HTTP 200 to guests. |
| Applicant signup, verification, submission and activation | PARTIALLY IMPLEMENTED | Live RPCs exist and isolated contracts pass. Live SMTP and lifecycle need an approved test. |
| Teacher review workflow | PARTIALLY IMPLEMENTED | Admin decision exists. Rejection reason, history and delivery to roleless applicants remain. |
| Student and parent onboarding | PARTIALLY IMPLEMENTED | Existing implementation retained. Production email and role-specific flow unverified in this batch. |
| Public course catalog and admin publication | PARTIALLY IMPLEMENTED | Existing routes and production catalog schema. Authoring and review of teacher drafts and revisions are missing. |
| Course cover storage | NOT IMPLEMENTED | Inventory has only the private finance receipts bucket. |
| Remedial classes | PARTIALLY IMPLEMENTED | Production schema verified. Authenticated feature checks and remedial session/attendance integration remain. |
| Manual meeting links | PARTIALLY IMPLEMENTED | Production table and RPCs verified. Authenticated meeting journey remains unverified. |
| Google Meet OAuth | FRONTEND ONLY | Configuration indicator exists. Provider authorization and meeting creation are unfinished. |
| Zoom connection | PARTIALLY IMPLEMENTED | Server-side account check exists. Real credentials and meeting lifecycle are unverified. |
| Messaging and notifications | PARTIALLY IMPLEMENTED | Base RPCs and private Broadcast policy exist. Remedial messaging schema verified. Role-specific production checks remain. |
| Standard attendance | PARTIALLY IMPLEMENTED | Live roster, attendance and events tables exist. Authenticated production journeys remain unverified. |
| Remedial attendance | NOT IMPLEMENTED | Session schema currently requires the existing learning group model. |
| Owner/admin, teacher, student, parent, customer service, manager, support dashboards | PARTIALLY IMPLEMENTED | Routes and data-backed surfaces exist. Dedicated authenticated checks, fallback review and accurate counts remain. |
