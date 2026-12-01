# Regression results

The local implementation at 07eabc1 passed TypeScript, full ESLint, all 366 unit tests and the production-mode build with the established application configuration. The isolated preview runner passed 126 browser cases, 42 each in Chromium, Firefox and WebKit. Finance, exam and reporting PostgreSQL contracts passed, and the isolated server shut down.

Authenticated Chromium separately passed 35 candidate dashboard route loads: all 19 Owner destinations and all 16 Admin destinations. See [control acceptance](11_FUNCTIONAL_CONTROL_ACCEPTANCE.md) for the responsive and authorization results. The guarded live mutation suite remained blocked because the disposable Supabase instance was not configured at 127.0.0.1:54321.
