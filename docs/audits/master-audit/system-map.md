# System map and functional gap analysis

## Product and architecture

LiveSchool serves an Arabic-first education workflow. Guests find curricula, teachers, courses and groups. Student and Parent accounts move through enrollment, schedules, learning, attendance and assignments. Teachers provide learning materials, lead sessions and review work. Staff manage catalog, approvals, cases, administration, finance and reporting. The approved baseline and deferred features are documented in the [MVP scope](../../../docs/phase-0.1/03-mvp-scope-and-priorities.md) and [requirements matrix](../../../docs/phase-0.1/02-requirements-matrix.md).

```mermaid
flowchart LR
    U["Guest, learner, guardian, teacher or staff"] --> I["Arabic RTL public pages or role dashboard"]
    I --> N["Hostinger Next.js proxy and App Router"]
    N --> C["src/dashboards and feature components"]
    C --> A["Server Actions, server readers and browser RPC clients"]
    A --> S["Supabase Auth, Data API, Storage and Realtime"]
    S --> D["PostgreSQL tables, grants, RLS, RPCs and jobs"]
    D --> E["Scheduled reminders and scoped meeting URLs"]
    C --> X["Turnstile, email flows, Meet and Zoom"]
```

The repository uses Next.js 16.4.6 App Router, React 19.3.1, strict TypeScript 6.0.3, Tailwind CSS 4.3.5 and Cairo typography. Local checks used Node.js 24.19.0. Supabase PostgreSQL is the persistent store. The application uses Supabase Auth cookies, the user's session client for role-aware calls, and a server-only privileged client for specific data paths. Supabase Storage holds objects and Realtime delivers eligible events. Next.js uses webpack for the production build. Hostinger deploys from GitHub main according to the deployment guide. Production HSTS and CSP were observed. No staging origin or disposable Auth/Realtime environment was established. [Architecture](../../../docs/project-architecture/00_ARCHITECTURE_OVERVIEW.md) [Deployment](../../../docs/project-architecture/12_DEPLOYMENT_GUIDE.md)

## Interfaces and journeys

| User or interface | Journey through modules and persistence | Current gap |
| --- | --- | --- |
| Guest public routes | Home, structure and catalog pages use published curriculum, teacher and group readers. Contact and intake point to support workflows. | Site Lock prevents guest home/catalog access. Public search-to-enrollment journey behind the lock remains unverified. |
| Account, Applicant | Login/register/reset and account callback use Supabase Auth. Teacher apply/track uses a separate verification and approval workflow. | Guest forms rendered. Email delivery, expiry, recovery, duplicate handling and approval remain unverified. |
| Owner and Admin, /admin | Catalog, structure, groups, enrollment, people, teachers, applications, schedule, attendance, assignments, permissions, finance and system controls. Owner URL redirects to /admin. Privileged reads and RPCs depend on corresponding server authorization. | Owner-only link visibility, assignment lifecycle, structure upload mismatch and attendance correctness. |
| Manager, /manager | Role workspace for requests, operational follow-up and eligible reports; navigation is restricted by the live route registry. | Map inactive routes to approved equivalents. Verify queue handoffs, stale deep links and delegated permissions. |
| Customer Service, /customer-service | Intake and request handling, with eligible remedial class operations. | Verify case assignment, resolution, handoff and PII visibility by scope. |
| Support, /support | Support requests, messaging and delegated remedial access. | Verify escalation, history, reply delivery and recovery after reconnect. |
| Teacher, /teacher | Courses, groups, content, schedules, live sessions, attendance, assignment publishing and review. | Review queue can omit older items. Edits lose Teacher context. Meeting and Realtime acceptance are open. |
| Student, /student | Public enrollment or group request leads to courses, library, calendar, meeting join, attendance, submissions, exams and finance status. | Validate enrollment-to-access timing and revocations. Archive and submit eligibility diverge. |
| Parent, /parent | Linked learner records power course, progress, assignment and attendance views. Support and notifications link into learner context. | Assignment cards render unauthorized controls. Verify linked sibling switching and cross-family isolation. |
| Shared authenticated routes | Messages, notifications, exam management/attempts, finance and reports use their own database RPCs or feature code. | Verify notification destinations, direct reads and deep links, exam timers/release, finance reconciliations and current reporting. |

## Feature ownership and data contracts

| Feature module | Main responsibility | Data path to verify |
| --- | --- | --- |
| auth | Identity, onboarding, account lifecycle, route access | Supabase Auth, profiles, account_roles, scoped administrative actions |
| home, catalog, structure | Discovery and curriculum hierarchy | Published curriculum/student-facing readers; privileged administrative mutations and image Storage |
| enrollments | Enrollment, groups, learner eligibility and approval | Group membership, guardian links, course enrollment and finance access rules |
| lessons, content | Preview and protected learning materials | Course and lesson publication, entitlement checks, media access |
| sessions, attendance | Schedule, roster, participation and reporting | Sessions, roster snapshots, marks and corrections. Regular/remedial denominator and reporting correctness are open. |
| remedial-classes | Class lifecycle, delegation, requests and membership | Class RPCs, class membership, shared sessions. Member/session/chat scopes must agree on revocation. |
| integrations/meetings | Provider configuration and manual link validation | Server-side provider configuration. Join URL is fetched with a session client through class_session_join_url so database authorization remains decisive. |
| chat, messaging | Direct/group/class conversation, tickets, announcements and notifications | Scoped history and write RPCs, member policies, attachment Storage and Realtime |
| support | Intake and service queues | Scoped support case workflow and notifications |
| teachers | Directory, applications and administration | Teacher profile, applicant verification, approval and intro video handling |
| assignments | Assign, submit, review, edit, archive and delete | Course assignments, submissions and course/guardian scope. Five source-confirmed lifecycle and UX issues. |
| exams | Exam management, attempts, grading and release | Database-owned transitions, timers, permissions and scheduled finalization |
| finance | Orders, access, accounting and statements | Finance RPCs, postings, gated receipts, external payment configuration |
| reporting | Activity and scoped exports | reporting_activity with date/filter/store scope and CSV/print. Phase 02.4 remains pending. |

Route-group folders under src/app are entry points. The seven dashboard presentations are under src/dashboards with shared shell components. src/features is the business ownership layer. Generic utilities belong under src/shared. Supabase clients live under src/lib/supabase. The import scan found two cycle paths, one involving a dynamic import and one with a type-only edge. The shared assignment card currently mixes role-specific staff controls and learner rendering. Extracting role-aware behavior should preserve existing route and shared rule contracts. No removal decision follows from a static reference search alone.

## Product decisions needed before implementation

- Confirm audience and launch timetable for open catalog discovery versus restricted onboarding.
- Define assignment archive effects on open submissions, records retention, Teacher review and learner feedback.
- Define Owner-only navigation expectations, multi-role action context, and any organization or branch isolation requirements. The source review established role, course, class and family scopes. It did not establish organizational tenancy.
- Confirm which attendance statuses count as held, present, late, excused and unmarked. Confirm Egypt civil-day windows for reporting.
- Set intended commercial scope, receipt activation criteria and operating ownership. Historical requirements leave several advanced features outside the approved baseline.
