# LiveSchool

Arabic-first Next.js education platform with public discovery pages, Supabase-backed account portals, and a limited set of intentionally retained previews.

## Developer guides

Start with the [architecture overview](docs/project-architecture/00_ARCHITECTURE_OVERVIEW.md), [directory tree](docs/project-architecture/01_PROJECT_STRUCTURE.md), [dashboard map](docs/project-architecture/02_DASHBOARD_FILE_MAP.md), and [feature ownership](docs/project-architecture/03_FEATURE_MODULE_MAP.md). See [development and tests](docs/project-architecture/11_TESTING_GUIDE.md) and the [cleanup report](docs/project-cleanup/07_FINAL_CLEANUP_REPORT.md).

## Current stack and boundaries

- Next.js 16.4.6 App Router with the webpack production build, React 19.3.1, strict TypeScript 6.0.3, Tailwind CSS 4.3.5, ESLint 9, and locally served Cairo fonts.
- Supabase Auth, PostgreSQL, Storage, row-level security, and server actions through `@supabase/ssr` and `@supabase/supabase-js`.
- `src/proxy.ts` implements the supported Next.js proxy convention: session refresh, live-portal authentication, admin/manager role checks, intentional preview restrictions, and independent site locks. The obsolete root middleware hook is absent.
- Public courses, groups, enrollments, teacher profiles, attendance, assignments, and administrative readers use server-side Supabase queries when configured. Query failures are shown as errors, not fictional records or successful empty results.
- `/login` and `/register` are real account flows. Learner registration accepts only `student` or `parent`; database triggers create the profile and corresponding account role. Teacher onboarding remains a separate administrative flow.
- The seven signed-in dashboard interfaces are /admin, /manager, /customer-service, /support, /teacher, /student and /parent. /owner redirects to /admin. The route registry is src/features/auth/dashboard-roles.ts.
- Live messaging and notifications use authenticated sessions. Legacy fixture pages remain restricted to the explicit preview environment.
- Finance and exams use the existing database workflows. Commercial launch and external integrations depend on their separately approved configurations.

## Local setup

The installed Next.js release has a Node.js 20.9 runtime floor, but the current QA scripts and tests require Node.js 24.19 or newer because they execute TypeScript directly and use Node module hooks; this remediation was verified with Node.js 24.19.0. Authenticated mutation tests require an approved disposable Supabase runtime. Native PostgreSQL tests cover the finance, examination and reporting contracts independently.

```powershell
npm ci
if (!(Test-Path -LiteralPath .env.local)) { Copy-Item .env.example .env.local }
```

Edit `.env.local` and supply only local Supabase values. Never place production credentials, access tokens, database passwords, or hosted project metadata in this worktree.

```text
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<local-publishable-key>
SUPABASE_SECRET_KEY=<local-secret-key>
LIVESCHOOL_WEB_ORIGIN=http://127.0.0.1:3000
```

Start the approved local Supabase stack and apply its local migrations before using authenticated features. Then run:

```powershell
npm run dev
```

Without Supabase configuration, public catalog/groups pages remain reachable but show an explicit unavailable-data error rather than a successful empty result; course-detail fixture URLs return 404, and account-dependent operations are unavailable. This is not a substitute for a configured live environment.

## Verification

### Isolated preview gate

```powershell
npm run test:qa:preview
```

This command runs lint, typecheck, all Node unit tests, and the selected database-independent Chromium, Firefox, and WebKit suite. Playwright builds once and starts a fresh loopback HTTPS server for each browser on `127.0.0.1:3143` inside its scrubbed server environment, forces explicit test markers and the approved local Supabase URL, and supplies no Supabase credentials. The preview server needs OpenSSL 1.1.1 or newer for its ephemeral certificate. On Windows it can also use OpenSSL from the default Git for Windows installation. The guarded test build refuses to compile a conflicting public environment marker. Coverage includes authentication redirects, supported route protection, restricted preview routes, site locks, registration controls, unavailable data states, and unit-level attendance/chat/mutation regressions.

### Local live integration gate

Run only against a disposable local Supabase instance at `http://127.0.0.1:54321`. Set local keys in the shell, never in committed files:

```powershell
$env:LIVESCHOOL_ENV = "test"
$env:LIVESCHOOL_LIVE_TESTS = "1"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "<local-publishable-key>"
$env:NEXT_PUBLIC_LIVESCHOOL_TEST_ALLOWED_PUBLISHABLE_KEY = "<same-local-publishable-key>"
$env:SUPABASE_SECRET_KEY = "<local-secret-key>"
$env:LIVESCHOOL_TEST_ALLOWED_SECRET_KEY = "<same-local-secret-key>"
$env:LIVESCHOOL_TEST_ALLOW_SERVICE_ROLE = "1"
npm run test:qa:live
```

The live project rebuilds the application because the public Supabase key is compiled into browser bundles. It creates and removes synthetic local accounts to verify student/parent metadata and triggered roles, admin role denial/allow behavior, and read-only fixture chat. The `test:qa:live` wrapper fails before Playwright when explicit opt-in or exactly allowlisted local keys are missing, and it rejects reports with zero executed tests, any skipped mandatory test, flaky tests, or failures. A direct Playwright invocation may display skips, but that result is **BLOCKED / NOT RUN**, never passed. Remote endpoints and unapproved modern or legacy API keys are rejected before client initialization, including in the live admin harness.

`npm run test:e2e` still selects the historical broad Playwright suite. Some legacy tests assert removed fixture/preview behavior and are not the Phase 01 acceptance gate; use the two scoped QA commands above.

## Production protection

- Test execution requires `LIVESCHOOL_ENV=test` or the explicit public test marker and accepts only the exact approved local Supabase endpoint. `LIVESCHOOL_LIVE_TESTS=1` also activates these guards and never bypasses the marker requirement.
- Management tokens and database credentials are prohibited in test mode. Supabase API keys must exactly match the explicit local-key allowlist, regardless of whether they use modern `sb_*` or legacy JWT formatting.
- A local service-role key additionally requires `LIVESCHOOL_TEST_ALLOW_SERVICE_ROLE=1`; both the live test runner and the scoped local test server require that explicit opt-in.
- Legitimate non-test environment configuration is preserved. Test guards do not silently rewrite production settings.
- `.env.example` contains no hosted credentials. Broad structural releases require separate deployment approval.

## Documentation

- [Current Phase 0.1 requirements review](docs/phase-0.1/README.md) — earlier analysis; not implementation approval.
- [Historical UI architecture](docs/ui/frontend-architecture.md)
- [Historical route inventory](docs/ui/route-inventory.md)
- [Historical UI implementation report](docs/ui/implementation-report.md)
- [Historical dashboard preview scope](docs/ui/dashboard-previews.md)

Older UI documents describe earlier frontend-only deliveries. Their statements about absent Supabase, public mock portals, or demo-only authentication are historical, not current runtime claims. Unresolved editorial publication rules, guardian policy, commercial terms, and later integration phases still require separate approval.

## Development workspace

Use `D:/Projects-code/liveschool` for development. Verify the root with `git rev-parse --show-toplevel` before making changes. Follow [the workspace rules](AGENTS.md) for migrations, tests, documentation, and external files.

## فصول التقوية وتكاملات الحصص

- [فصول التقوية والصلاحيات](docs/remedial-classes/README.md)
- [روابط الحصص وإعداد مزودي الاجتماعات](docs/meeting-integrations/README.md)
- [المحادثات والإشعارات](docs/messaging-activation/README.md)
