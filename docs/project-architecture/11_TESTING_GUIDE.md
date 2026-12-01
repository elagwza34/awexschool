# Testing

Run npm run typecheck, npm run lint, npm test and npm run build. npm run test:preview:browsers builds the isolated web application and runs Chromium, Firefox and WebKit, including chat and Site Lock. npm run test:qa:sql starts a disposable native PostgreSQL fixture. npm run test:qa:live requires an approved disposable Supabase runtime on 127.0.0.1:54321 and explicit local key allowlists. See the [QA lanes](../comprehensive-audit-remediation/24_QA_EXECUTION_LANES.md) before running acceptance.
