# Current system audit

On 4 December 2026, Hostinger reported a completed Next.js build from `main` at `a25844fd2ab75239fbb8e56ff57ba379b3342e3c`. Local HEAD and GitHub `main` match. Hostinger uses Node.js 22, npm, `.next`, and Git auto-deployment.

Production returned HTTP 200 for `/teachers/apply` and `/register`. Site Lock returned HTTP 401 for the homepage and tested protected routes. The public route response and guest boundary are verified. Authenticated business workflows need dedicated QA sessions.

Routes under `src/app` delegate to feature code under `src/features` and presentation under `src/dashboards`. Owner and admin share the admin presentation. The production inventory used project `ttldhvtrhsaiqxddcdwa`. See the [gap matrix](02_FEATURE_GAP_MATRIX.md) and [database inventory](03_DATABASE_AND_RLS_AUDIT.md).

Masked Hostinger metadata lists the Supabase URL, publishable key and server secret variables, `LIVESCHOOL_WEB_ORIGIN`, `NEXT_PUBLIC_APP_URL`, `LIVESCHOOL_OWNER_EMAIL`, Site Lock, and the three teacher tracking Turnstile settings. It lists no provider OAuth configuration and no trusted proxy variables. The applicant signup and submission path uses durable rate limits without IP forwarding. Tracking still uses CAPTCHA and falls back to the server's common unknown-IP quota. Variable names confirm presence only.

The guest HTTP sweep also returned 200 for `/login`, `/reset-password` and `/teachers/track`. Site Lock returned 401 for the course and teacher catalogs, discovery pages, role dashboards, messages and notifications. The legacy `/dashboards` entry redirected. These responses confirm route and lock behavior without establishing authenticated feature availability.
