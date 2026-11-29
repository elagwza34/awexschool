# Admin login-gate investigation

The timed-out tests used a fresh guest browser, navigated straight to /admin and waited for the retired horizontal preview menu. They provided neither a login fixture nor stored authenticated state. The login redirect preserved the intended path. There was no evidence of a browser startup, application readiness or Site Lock failure.

The new guest regression verifies the actual /login destination and next value for /admin, /owner, schedules and Owner settings across all three requested widths. It checks absent protected links, RTL, visible heading and no document overflow. The schedule login gate has an axe scan. The protected test configuration retains the same environment and application safeguards.

Authenticated navigation moved into the existing guarded local Supabase suite. It signs in with a database-backed account, uses the shared administration sidebar model, checks active destination focus and RTL at each width, and verifies that ordinary Admin cannot access Owner settings. This verification is pending. Local Supabase CLI reports that neither Docker nor Podman is available, ports 54321 and 54322 have no listener, and the live runner refuses to start without explicit disposable-environment authorization and allowlisted local keys.

Three individually isolated Chromium tests passed at 375, 768 and 1440px. The serial three-engine targeted run passed 12 Admin guest cases, including the schedule accessibility gate. The separate broad suite exposes additional legacy guest/fixture assumptions and remains a deployment blocker.
