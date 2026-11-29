# Authenticated production QA

The active production baseline was faa842a. The workspace release candidate was not deployed. The configured application server key passed a scoped Supabase Auth Admin authorization check against the exact linked production project. QA identities were newly created and email-confirmed using dedicated synthetic labels. Stored credentials remained in process memory. Browser states were held in an ACL-restricted ignored directory and removed at cleanup.

| Technical role | Dashboard | Live app login and role readback | RTL and overflow at 390/1440 | Messages search and clear |
|---|---|---|---|---|
| Owner | /admin | PASS | PASS | PASS |
| Admin | /admin | PASS | PASS | PASS |
| Manager | /manager | PASS | PASS | PASS |
| Customer Service | /customer-service | PASS | PASS | PASS |
| Support | /support | PASS | PASS | PASS |
| Teacher | /teacher | PASS | PASS | PASS |
| Student | /student | PASS | PASS | PASS |
| Parent | /parent | PASS | PASS | PASS |

Customer Service uses the existing authorized Owner staff role transition from Support. The generic creation RPC intentionally declined Customer Service. Authenticated Owner role assignment persisted and the resulting role was independently read back before app login.

Owner opened `/admin/settings` in production. Admin initially appeared to stay on the settings URL when checked immediately after navigation. A fresh authenticated browser session verified the final redirect to `/account` after the streamed response hydrated. The corrected read-only setup also passed the Admin dashboard and Messages heading checks with HTTP 200 for both routes. Across all runs, 19 dedicated Auth bans were verified.

The first cohort verified seven logins. Its runner used Playwright's default output root and cleared local test artifacts, including temporary session state and a setup-stage native fixture. Both were disposable. The read-only config now uses a dedicated output subdirectory. The second cohort verified all eight logins. Under the old no-JavaScript read-only configuration, the protected route loaded but a visible dashboard or inbox heading was not available. Read-only acceptance now allows hydration while permitting only approved same-origin GET requests and closing WebSockets. Browser downloads, service workers and capture artifacts remain disabled. The initial failed read-only attempts are preserved as failures in this report.

The 79 old authentication cases require adapting their legacy fixture flows or running them against an approved disposable Supabase stack. The live navigation and input checks above do not replace those persistence and authorization assertions. Create, edit, save, archive, assignment approval, publish, export and KPI accuracy remain open in this follow-up. No real customer data was modified or used as a mutation fixture.
