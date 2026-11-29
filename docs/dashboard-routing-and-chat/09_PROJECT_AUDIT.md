# LiveSchool project audit

Audit revision: b214b7d. Hostinger reported the same deployed commit for liveschool.awexen.com.

## Release and database evidence

- Local and production migration filenames matched for all 38 entries.
- Production catalog review found 70 RLS-enabled application tables across public, academic, and finance. The scan found zero tables granted direct SELECT to anon or authenticated with RLS disabled. RPC-level authorization requires separate tests.
- Receipt uploads remain disabled. Production recovery remains unverified under the existing waiver.
- npm audit --omit=dev found zero known vulnerabilities in resolved production dependencies. The tracked-file credential-pattern scan returned zero matches. These checks are limited to their configured sources and patterns.

## Routing and coverage

The inventory contains 100 page files and two GET handlers. Its source classifications distinguish live pages from legacy preview wrappers. A URL template probe checks route behavior with representative parameters. Authenticated role requests and message delivery checks are recorded separately.

## Findings

- Some legacy chat aliases in b214b7d redirect to /messages without carrying a selected thread or ticket. The canonical inbox and its login return preserve accepted query state. Retain both paths in regression coverage.
- The approved preview configuration runs a selected regression suite. The source checkout contains additional fixture or live Playwright specs with separate setup requirements; complete control-by-control evidence remains open.
- Preview-only course readers and the legacy subscription preview have real source files. Their protected redirects preserve production isolation. These pages require authoritative data and new acceptance checks before any production activation.

## Executed checks

- All 102 App Router entries were probed as guests on the isolated production-mode build: 19 HTTP 200, 79 redirects, four HTTP 404, and zero server errors. Zero portal templates returned 200 to guests. Dynamic templates used a representative parameter.
- The live matrix made 140 authenticated requests covering 73 route templates and all eight roles. It observed 117 HTTP 200 responses, 23 redirects, and zero server errors. Seventeen distinct templates redirected to the Account destination during these role probes. Preview-only readers and subscription pages were among these routes.
- Simultaneous Student and Teacher browser sessions verified live unread updates, notification creation, one persisted QA message, refresh persistence, and stored read status. An unrelated Student account was denied the same message in both the browser and a scoped database read.
- Eight inspected messaging RPC entry points granted execution to authenticated and denied execution to anonymous callers. Guest requests to production home and Messages still returned HTTP 401 under Site Lock.
- All ten QA accounts were retired. The QA course returned to draft and its group was deactivated.

Final validation passed TypeScript, ESLint, the production-mode build, 341 unit tests, 96 configured preview browser tests, 15 isolated chat browser tests, and the native PostgreSQL messaging integration. Complete authenticated interaction coverage and production recovery remain open.
